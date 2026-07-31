#include "application/sampling.h"

#include <math.h>
#include <string.h>

#include "esp_log.h"
#include "esp_timer.h"

#include "adapters/ble_gatt_profile.h"
#include "domain/buffer.h"
#include "domain/models.h"
#include "domain/state_machine.h"
#include "domain/waveform.h"

static const char *TAG = "sampling";

/* Seed 42, matching WaveformGenerator/StepCadenceModel's dataclass
 * defaults — keeps the "looks the same on a fresh boot" behavior of the
 * Python simulator, not that bit-identical output matters here (see
 * domain/waveform.h's header comment on the PRNG divergence). */
#define WAVEFORM_SEED 42u
#define STEP_SEED 42u

/* Same 1-second base tick as firmware-simulator/application/sampling.py's
 * default tick_seconds, scaled by playback_speed (SET_PLAYBACK_SPEED
 * control command) exactly like CompressedClock does there: the *timer
 * period* changes, but each tick still always represents exactly
 * BASE_TICK_SECONDS of simulated elapsed time passed into the domain
 * models — the domain layer has no notion of playback speed at all,
 * same split as the Python simulator's clock vs. domain layers. */
static const float BASE_TICK_SECONDS = 1.0f;
static float playback_speed = 1.0f;
static esp_timer_handle_t tick_timer;

static waveform_generator_t waveform;
static step_cadence_model_t steps;
static connection_state_machine_t state_machine;
static reading_buffer_t buffer;

static uint16_t hr_seq, battery_seq, step_seq, status_seq;
static float battery_percent = 100.0f;

static uint16_t next_seq(uint16_t *seq)
{
    uint16_t value = *seq;
    *seq = (uint16_t)(*seq + 1);
    return value;
}

static void publish_reading(const buffered_reading_t *item)
{
    switch (item->type) {
    case BUFFERED_HEART_RATE:
        ble_gatt_profile_notify_heart_rate(item->value.heart_rate);
        break;
    case BUFFERED_BATTERY:
        ble_gatt_profile_notify_battery(item->value.battery);
        break;
    case BUFFERED_STEP:
        ble_gatt_profile_notify_step_count(item->value.step);
        break;
    case BUFFERED_DEVICE_STATUS:
        ble_gatt_profile_notify_device_status(item->value.device_status);
        break;
    }
}

static void drain_visit(const buffered_reading_t *item, void *ctx)
{
    (void)ctx;
    publish_reading(item);
}

/* Mirrors SamplingUseCase._publish_or_buffer(): while STREAMING, flush
 * anything buffered from a disconnected stretch first (oldest-first, so
 * a client sees the gap filled in order), then publish the new reading;
 * otherwise the reading goes into the buffer instead of being dropped
 * silently. */
static void publish_or_buffer(buffered_reading_t item)
{
    if (state_machine.status == CONN_STATUS_STREAMING) {
        if (reading_buffer_count(&buffer) > 0) {
            uint16_t flushed = reading_buffer_drain(&buffer, drain_visit, NULL);
            ESP_LOGI(TAG, "flushed %u buffered readings on reconnect", flushed);
        }
        publish_reading(&item);
    } else {
        reading_buffer_push(&buffer, item);
    }
}

static void emit_status(void)
{
    device_status_reading_t reading = {
        .status = state_machine_to_wire(state_machine.status),
        .seq = next_seq(&status_seq),
    };
    buffered_reading_t item = {.type = BUFFERED_DEVICE_STATUS};
    item.value.device_status = reading;
    publish_or_buffer(item);
}

static void tick(void *arg)
{
    (void)arg;

    uint8_t hr = waveform_tick(&waveform, BASE_TICK_SECONDS);

    int16_t step_delta;
    uint32_t cumulative =
        step_cadence_tick(&steps, BASE_TICK_SECONDS, waveform_is_active(&waveform), &step_delta);

    battery_percent -= 0.0005f * BASE_TICK_SECONDS;
    if (battery_percent < 0.0f) {
        battery_percent = 0.0f;
    }

    heart_rate_reading_t hr_reading = {.value = hr, .seq = next_seq(&hr_seq)};
    step_reading_t step_reading = {
        .cumulative = cumulative, .delta = step_delta, .seq = next_seq(&step_seq)};
    battery_reading_t batt_reading = {
        .percent = (uint8_t)lroundf(battery_percent), .seq = next_seq(&battery_seq)};

    buffered_reading_t hr_item = {.type = BUFFERED_HEART_RATE};
    hr_item.value.heart_rate = hr_reading;
    publish_or_buffer(hr_item);

    buffered_reading_t step_item = {.type = BUFFERED_STEP};
    step_item.value.step = step_reading;
    publish_or_buffer(step_item);

    buffered_reading_t batt_item = {.type = BUFFERED_BATTERY};
    batt_item.value.battery = batt_reading;
    publish_or_buffer(batt_item);
}

void sampling_init(void)
{
    waveform_init(&waveform, WAVEFORM_SEED);
    step_cadence_init(&steps, STEP_SEED);
    state_machine_init(&state_machine, CONN_STATUS_ADVERTISING);
    reading_buffer_init(&buffer);

    const esp_timer_create_args_t args = {
        .callback = &tick,
        .arg = NULL,
        .name = "sampling_tick",
    };
    ESP_ERROR_CHECK(esp_timer_create(&args, &tick_timer));
    ESP_ERROR_CHECK(esp_timer_start_periodic(tick_timer, (uint64_t)(1000000 / playback_speed)));
    ESP_LOGI(TAG, "sampling started at %.1fx", playback_speed);
}

static void set_playback_speed(float multiplier)
{
    if (multiplier <= 0.0f) {
        return;
    }
    playback_speed = multiplier;
    esp_timer_stop(tick_timer);
    esp_timer_start_periodic(tick_timer, (uint64_t)(1000000 / playback_speed));
    ESP_LOGI(TAG, "playback speed -> %.1fx", playback_speed);
}

void sampling_handle_connection_event(ble_conn_event_t event)
{
    if (event == BLE_CONN_EVENT_CONNECTED) {
        /* Mirrors SamplingUseCase.on_client_connected(): only transition
         * if not already streaming. CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1
         * means the original "2nd+ client" scenario this guards against
         * (docs/00_Journey_Log.md, 2026-07-23) can't literally recur on
         * this hardware, but the guard itself is still correct — a
         * CONNECTED->STREAMING replay while already STREAMING would be
         * an illegal transition regardless of why CONNECT fired twice. */
        if (state_machine.status != CONN_STATUS_STREAMING) {
            state_machine_transition_to(&state_machine, CONN_STATUS_CONNECTED);
            state_machine_transition_to(&state_machine, CONN_STATUS_STREAMING);
            ESP_LOGI(TAG, "state -> STREAMING");
        }
        emit_status();
    } else {
        state_machine_transition_to(&state_machine, CONN_STATUS_DISCONNECTED);
        state_machine_transition_to(&state_machine, CONN_STATUS_RECONNECTING);
        ESP_LOGI(TAG, "state -> RECONNECTING");
        emit_status();
    }
}

control_result_t sampling_handle_control_write(control_opcode_t opcode, const uint8_t *params,
                                                uint16_t params_len)
{
    control_result_t result = {.success = true, .message = ""};

    switch (opcode) {
    case CONTROL_OP_SET_PLAYBACK_SPEED: {
        if (params_len < 4) {
            result.success = false;
            snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "bad params");
            break;
        }
        float multiplier;
        memcpy(&multiplier, params, sizeof(float)); /* little-endian, matches struct.pack("<f", ...) */
        set_playback_speed(multiplier);
        snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "speed=%.0fx", multiplier);
        break;
    }

    case CONTROL_OP_SET_ACTIVITY_MODE: {
        if (params_len < 1) {
            result.success = false;
            snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "bad params");
            break;
        }
        activity_mode_t mode = (activity_mode_t)params[0];
        waveform_set_forced_mode(&waveform, true, mode);
        ESP_LOGI(TAG, "activity mode -> %d", (int)mode);
        snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "mode=%d", (int)mode);
        break;
    }

    case CONTROL_OP_REQUEST_SYNC: {
        uint16_t count = reading_buffer_count(&buffer);
        if (state_machine.status == CONN_STATUS_STREAMING && count > 0) {
            uint16_t flushed = reading_buffer_drain(&buffer, drain_visit, NULL);
            ESP_LOGI(TAG, "request_sync flushed %u buffered readings", flushed);
            /* "sync=%u", not "flushed=%u" -- CONTROL_RESULT_MESSAGE_MAX
             * tightened to 11 by the protobuf migration (domain/control.h),
             * and GCC's -Wformat-truncation must be able to prove this
             * snprintf can't truncate against a uint16_t's full worst
             * case (65535, 5 digits), not this buffer's actual runtime
             * bound (READING_BUFFER_CAPACITY=500, 3 digits) -- the
             * compiler has no way to know that bound holds. "sync=" (5
             * chars) + 5 digits + null = 11 fits exactly; "flushed="
             * (8 chars) didn't. See proto/control.options for the full
             * byte-budget writeup. */
            snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "sync=%u", flushed);
        } else {
            snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "no backlog");
        }
        break;
    }

    case CONTROL_OP_OTA_STUB:
        ESP_LOGI(TAG, "ota_stub received (not implemented, stub)");
        snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "updated");
        break;

    default:
        result.success = false;
        snprintf(result.message, CONTROL_RESULT_MESSAGE_MAX, "unknown op");
        break;
    }

    return result;
}
