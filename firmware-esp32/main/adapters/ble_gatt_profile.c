/* This project's actual GATT profile, built on top of the generic
 * ble_peripheral_sdk component (components/ble_peripheral_sdk/) — see
 * ble_gatt_profile.h for the split between "generic NimBLE plumbing"
 * (the SDK) and "what this specific wearable's characteristics mean"
 * (this file). Service/characteristic table matches docs/03 §4 exactly:
 *
 *   Heart Rate (0x180D)        -> Heart Rate Measurement (0x2A37)   Notify
 *   Battery (0x180F)           -> Battery Level (0x2A19)            Read, Notify
 *   Wearable Activity (custom, base 6e400001-b5a3-f393-e0a9-e50e24dcca9e)
 *       -> Step Count      (...002)  Notify
 *       -> Device Status   (...003)  Read, Notify
 *       -> Control Point   (...004)  Write, Write Without Response, Notify
 */
#include "adapters/ble_gatt_profile.h"

#include <string.h>

#include "esp_log.h"
#include "host/ble_hs.h"
#include "host/ble_uuid.h"

#include "ble_peripheral_sdk.h"

static const char *TAG = "ble_gatt_profile";

/* How long to wait after connecting before requesting a wider connection
 * interval via ble_peripheral_sdk's config below -- long enough that a
 * real central's initial GATT setup (service discovery + enabling all
 * five characteristics' CCCDs) has already finished at whatever fast
 * interval it started the connection with, so this optimization for
 * steady-state power never fights the interval that setup itself
 * benefits from. */
#define CONN_PARAM_UPDATE_DELAY_US (3 * 1000 * 1000)

/* --- UUIDs ------------------------------------------------------------
 *
 * Standard 16-bit UUIDs (Heart Rate, Battery) are BLE SIG-assigned —
 * declared directly.
 *
 * The custom Wearable Activity service reuses the same 128-bit UUID
 * base as docs/03 §4 (6e400001-b5a3-f393-e0a9-e50e24dcca9e, matching
 * firmware-simulator's protocol exactly). NimBLE's BLE_UUID128_DECLARE
 * takes the 16 bytes in little-endian wire order — i.e. reversed from
 * how the UUID string reads left-to-right. Only the last array element
 * differs between these four declarations (0x01 service / 0x02 step /
 * 0x03 status / 0x04 control), matching the string's last byte
 * (6e400001 / ...002 / ...003 / ...004).
 *
 * FLAG FOR HARDWARE BRING-UP: this byte-reversal is the single most
 * common real bug with custom NimBLE UUIDs ("service doesn't show up
 * in a scanner") — verify with a real BLE scanner (e.g. nRF Connect)
 * against real hardware before trusting this is exactly right; don't
 * take this comment's word for it.
 */
static const ble_uuid128_t wearable_activity_svc_uuid =
    BLE_UUID128_INIT(0x9e, 0xca, 0xdc, 0x24, 0x0e, 0xe5, 0xa9, 0xe0,
                      0x93, 0xf3, 0xa3, 0xb5, 0x01, 0x00, 0x40, 0x6e);
static const ble_uuid128_t step_count_chr_uuid =
    BLE_UUID128_INIT(0x9e, 0xca, 0xdc, 0x24, 0x0e, 0xe5, 0xa9, 0xe0,
                      0x93, 0xf3, 0xa3, 0xb5, 0x02, 0x00, 0x40, 0x6e);
static const ble_uuid128_t device_status_chr_uuid =
    BLE_UUID128_INIT(0x9e, 0xca, 0xdc, 0x24, 0x0e, 0xe5, 0xa9, 0xe0,
                      0x93, 0xf3, 0xa3, 0xb5, 0x03, 0x00, 0x40, 0x6e);
static const ble_uuid128_t control_point_chr_uuid =
    BLE_UUID128_INIT(0x9e, 0xca, 0xdc, 0x24, 0x0e, 0xe5, 0xa9, 0xe0,
                      0x93, 0xf3, 0xa3, 0xb5, 0x04, 0x00, 0x40, 0x6e);

#define GATT_HRS_UUID 0x180D
#define GATT_HRS_MEASUREMENT_UUID 0x2A37
#define GATT_BAS_UUID 0x180F
#define GATT_BAS_LEVEL_UUID 0x2A19

static const ble_uuid16_t hrs_svc_uuid = BLE_UUID16_INIT(GATT_HRS_UUID);
static const ble_uuid16_t hrs_measurement_uuid = BLE_UUID16_INIT(GATT_HRS_MEASUREMENT_UUID);
static const ble_uuid16_t bas_svc_uuid = BLE_UUID16_INIT(GATT_BAS_UUID);
static const ble_uuid16_t bas_level_uuid = BLE_UUID16_INIT(GATT_BAS_LEVEL_UUID);

/* --- State -------------------------------------------------------------
 * A single connection at a time (CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1,
 * sdkconfig.defaults, plus ble_peripheral_sdk's own explicit rejection
 * of a second connect event) — matches this project's one-device-one-app
 * scope everywhere else (docs/01 §6 lean-v1 decision).
 */
static uint16_t hr_measurement_handle;
static uint16_t battery_level_handle;
static uint16_t step_count_handle;
static uint16_t device_status_handle;
static uint16_t control_point_handle;

/* Last known value per notify characteristic, so a READ_CHR access
 * (only Battery and Device Status declare BLE_GATT_CHR_F_READ, but this
 * costs nothing to keep for all of them) returns real data instead of
 * zeros. */
static heart_rate_reading_t last_heart_rate = {0};
static battery_reading_t last_battery = {100, 0};
static step_reading_t last_step = {0};
static device_status_reading_t last_device_status = {DEVICE_STATUS_IDLE, 0};

static control_write_handler_t control_write_handler = NULL;
static connection_event_handler_t connection_event_handler = NULL;

/* --- Encoding: exact per-characteristic layout from docs/03 §4.1,
 * little-endian, plus the seq extension (§4.3). No characteristic-ID
 * framing byte here — see ble_gatt_profile.h's own "one real difference"
 * note.
 */
static void encode_heart_rate(const heart_rate_reading_t *r, uint8_t *out, uint16_t *len)
{
    out[0] = 0x00; /* flags: uint8 HR format, no optional fields */
    out[1] = r->value;
    out[2] = (uint8_t)(r->seq & 0xFF);
    out[3] = (uint8_t)(r->seq >> 8);
    *len = 4;
}

static void encode_battery(const battery_reading_t *r, uint8_t *out, uint16_t *len)
{
    out[0] = r->percent;
    out[1] = (uint8_t)(r->seq & 0xFF);
    out[2] = (uint8_t)(r->seq >> 8);
    *len = 3;
}

static void encode_step_count(const step_reading_t *r, uint8_t *out, uint16_t *len)
{
    out[0] = (uint8_t)(r->cumulative & 0xFF);
    out[1] = (uint8_t)((r->cumulative >> 8) & 0xFF);
    out[2] = (uint8_t)((r->cumulative >> 16) & 0xFF);
    out[3] = (uint8_t)((r->cumulative >> 24) & 0xFF);
    uint16_t delta_bits = (uint16_t)r->delta;
    out[4] = (uint8_t)(delta_bits & 0xFF);
    out[5] = (uint8_t)(delta_bits >> 8);
    out[6] = (uint8_t)(r->seq & 0xFF);
    out[7] = (uint8_t)(r->seq >> 8);
    *len = 8;
}

static void encode_device_status(const device_status_reading_t *r, uint8_t *out, uint16_t *len)
{
    out[0] = (uint8_t)r->status;
    out[1] = (uint8_t)(r->seq & 0xFF);
    out[2] = (uint8_t)(r->seq >> 8);
    *len = 3;
}

/* Control Point response: [opcode][result_code][msg_len][msg_bytes] —
 * mirrors gatt_codec.py's encode_control_response exactly. No
 * truncation: control_result_t.message is bounded at the struct level
 * (domain/control.h) so it always fits the 20-byte MTU here; a message
 * that didn't fit would be a bug at the call site, not something this
 * function should silently paper over (same rule the Python simulator
 * follows, after the M3.1 truncation bug — see journey log 2026-07-22).
 */
static void encode_control_response(control_opcode_t opcode, const control_result_t *result,
                                     uint8_t *out, uint16_t *len)
{
    uint8_t msg_len = (uint8_t)strnlen(result->message, CONTROL_RESULT_MESSAGE_MAX);
    out[0] = (uint8_t)opcode;
    out[1] = result->success ? 0x00 : 0x01;
    out[2] = msg_len;
    memcpy(&out[3], result->message, msg_len);
    *len = 3 + msg_len;
}

/* --- ble_peripheral_sdk read/write callbacks ----------------------------
 * Only characteristics that actually declare BLE_GATT_CHR_F_READ get a
 * read callback — NimBLE never routes a READ_CHR access to one that
 * doesn't (confirmed live during the Device Status investigation below),
 * so a callback for Heart Rate or Step Count would just be dead code:
 * both stay NOTIFY-only, matching this project's original behavior
 * exactly (this refactor changes where the code lives, not what it
 * does). Only Control Point has a real write callback, since it's the
 * only characteristic where an inbound write means something (a command
 * to execute), not just a value to cache.
 */
static void read_battery(void *arg, uint8_t *out, uint16_t *out_len, uint16_t out_buf_size)
{
    encode_battery(&last_battery, out, out_len);
}

static void read_device_status(void *arg, uint8_t *out, uint16_t *out_len, uint16_t out_buf_size)
{
    encode_device_status(&last_device_status, out, out_len);
}

static int write_control_point(void *arg, const uint8_t *data, uint16_t len, uint8_t *response,
                                uint16_t *response_len, uint16_t response_buf_size)
{
    if (len < 1) {
        ESP_LOGW(TAG, "control write rejected: empty payload");
        return BLE_ATT_ERR_UNLIKELY;
    }

    control_opcode_t opcode = (control_opcode_t)data[0];
    const uint8_t *params = &data[1];
    uint16_t params_len = len - 1;

    control_result_t result = {.success = false, .message = "no handler"};
    if (control_write_handler != NULL) {
        result = control_write_handler(opcode, params, params_len);
    }

    /* Respond via notification on the Control Point's own handle — a
     * real "command/response over the same characteristic" pattern,
     * same as Cycling Power's Control Point (docs/03 §4.5's precedent),
     * not a bespoke invention. ble_peripheral_sdk's generic dispatcher
     * handles the actual notify call once this callback returns; it
     * silently does nothing if the central isn't subscribed to Control
     * Point notifications — that's a client bug (sending a control
     * write without subscribing first), not something this adapter
     * should paper over. */
    encode_control_response(opcode, &result, response, response_len);
    return 0;
}

/* --- Service/characteristic table --------------------------------------
 * Data-driven config handed to ble_peripheral_sdk_init() — this table IS
 * this project's GATT profile; a second, different BLE peripheral
 * product would replace exactly this array (and the read/write callbacks
 * above it) while reusing the SDK component completely unchanged.
 */
static const ble_peripheral_sdk_characteristic_t hrs_chrs[] = {
    {
        .uuid = &hrs_measurement_uuid.u,
        .properties = BLE_GATT_CHR_F_NOTIFY,
        .on_read = NULL,
        .on_write = NULL,
        .out_handle = &hr_measurement_handle,
    },
};

static const ble_peripheral_sdk_characteristic_t bas_chrs[] = {
    {
        .uuid = &bas_level_uuid.u,
        .properties = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_NOTIFY,
        .on_read = read_battery,
        .on_write = NULL,
        .out_handle = &battery_level_handle,
    },
};

static const ble_peripheral_sdk_characteristic_t activity_chrs[] = {
    {
        .uuid = &step_count_chr_uuid.u,
        .properties = BLE_GATT_CHR_F_NOTIFY,
        .on_read = NULL,
        .on_write = NULL,
        .out_handle = &step_count_handle,
    },
    {
        .uuid = &device_status_chr_uuid.u,
        /* READ added 2026-07-31: NOTIFY-only meant the one real status
         * transition central apps actually need on connect (CONNECTED->
         * STREAMING, fired synchronously on BLE_GAP_EVENT_CONNECT — see
         * ble_peripheral_sdk.c) was silently dropped by the stack every
         * time -- it fires before any central has had a chance to
         * subscribe. This read callback already existed specifically to
         * serve exactly this fallback; this flag was the missing half.
         * Confirmed live: a real central (companion-app-native) read
         * "Reading is not permitted" attempting exactly this before the
         * fix. */
        .properties = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_NOTIFY,
        .on_read = read_device_status,
        .on_write = NULL,
        .out_handle = &device_status_handle,
    },
    {
        .uuid = &control_point_chr_uuid.u,
        /* WRITE_NO_RSP added 2026-07-31: only WRITE (with-response) was
         * declared, but BleTransportNative.js calls
         * writeWithoutResponse() -- CoreBluetooth enforces a
         * characteristic's advertised write-type support on the client
         * side, so a write-without-response against a characteristic
         * that never declared that property silently never reaches the
         * wire at all. Confirmed live: every setActivityMode tap timed
         * out waiting for a response ("no response ... within 3000ms")
         * because this write callback was never invoked in the first
         * place -- not a decode bug, not a missing response, the write
         * itself never arrived. */
        .properties = BLE_GATT_CHR_F_WRITE | BLE_GATT_CHR_F_WRITE_NO_RSP | BLE_GATT_CHR_F_NOTIFY,
        .on_read = NULL,
        .on_write = write_control_point,
        .out_handle = &control_point_handle,
    },
};

static const ble_peripheral_sdk_service_t services[] = {
    {
        .uuid = &hrs_svc_uuid.u,
        .characteristics = hrs_chrs,
        .characteristic_count = sizeof(hrs_chrs) / sizeof(hrs_chrs[0]),
    },
    {
        .uuid = &bas_svc_uuid.u,
        .characteristics = bas_chrs,
        .characteristic_count = sizeof(bas_chrs) / sizeof(bas_chrs[0]),
    },
    {
        .uuid = &wearable_activity_svc_uuid.u,
        .characteristics = activity_chrs,
        .characteristic_count = sizeof(activity_chrs) / sizeof(activity_chrs[0]),
    },
};

/* Translates ble_peripheral_sdk's generic connection events into this
 * project's own domain-specific ble_conn_event_t — the actual remaining
 * "adapter" job once the generic NimBLE plumbing moved into the SDK:
 * the application layer's connection_event_handler_t was always this
 * project's own type, never the SDK's, so something has to translate
 * between them. */
static void on_sdk_conn_event(ble_peripheral_sdk_conn_event_t event)
{
    if (connection_event_handler == NULL) {
        return;
    }
    connection_event_handler(event == BLE_PERIPHERAL_SDK_CONN_CONNECTED ? BLE_CONN_EVENT_CONNECTED
                                                                         : BLE_CONN_EVENT_DISCONNECTED);
}

/* --- Public API ---------------------------------------------------------- */
void ble_gatt_profile_init(control_write_handler_t on_control_write, connection_event_handler_t on_conn_event)
{
    control_write_handler = on_control_write;
    connection_event_handler = on_conn_event;

    const ble_peripheral_sdk_config_t config = {
        .device_name = "sim-device-001",
        .services = services,
        .service_count = sizeof(services) / sizeof(services[0]),
        .on_conn_event = on_sdk_conn_event,
        /* Real traffic here is tiny (three ~4-20 byte notifications,
         * once a second) -- a tight interval bought nothing but extra
         * radio-on time once past initial GATT setup. 80-100 units
         * (100-125ms, 1.25ms/unit) is comfortably under the 1Hz tick
         * with margin, not a guess: itvl_max must clear latency=0's
         * zero-skip requirement and still land well inside the 1000ms
         * tick period. This is a request, not a guarantee -- the
         * central can reject or counter-propose (ble_peripheral_sdk.c's
         * CONN_UPDATE logging shows whatever's actually negotiated),
         * matching how a real production wearable would trade initial-
         * pairing speed for steady-state battery life rather than
         * picking one interval for the whole connection. */
        .conn_param_update_delay_us = CONN_PARAM_UPDATE_DELAY_US,
        .conn_itvl_min = 80,
        .conn_itvl_max = 100,
        .conn_latency = 0,
        .conn_supervision_timeout = 400,
    };
    ble_peripheral_sdk_init(&config);
}

void ble_gatt_profile_notify_heart_rate(heart_rate_reading_t reading)
{
    last_heart_rate = reading;
    uint8_t buf[4];
    uint16_t len;
    encode_heart_rate(&reading, buf, &len);
    ble_peripheral_sdk_notify(hr_measurement_handle, buf, len);
}

void ble_gatt_profile_notify_battery(battery_reading_t reading)
{
    last_battery = reading;
    uint8_t buf[3];
    uint16_t len;
    encode_battery(&reading, buf, &len);
    ble_peripheral_sdk_notify(battery_level_handle, buf, len);
}

void ble_gatt_profile_notify_step_count(step_reading_t reading)
{
    last_step = reading;
    uint8_t buf[8];
    uint16_t len;
    encode_step_count(&reading, buf, &len);
    ble_peripheral_sdk_notify(step_count_handle, buf, len);
}

void ble_gatt_profile_notify_device_status(device_status_reading_t reading)
{
    last_device_status = reading;
    uint8_t buf[3];
    uint16_t len;
    encode_device_status(&reading, buf, &len);
    ble_peripheral_sdk_notify(device_status_handle, buf, len);
}
