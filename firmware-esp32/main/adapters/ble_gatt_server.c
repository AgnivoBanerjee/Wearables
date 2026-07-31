/* Real GATT/GAP server over NimBLE — see ble_gatt_server.h for the
 * adapter's role. Service/characteristic table matches docs/03 §4
 * exactly:
 *
 *   Heart Rate (0x180D)        -> Heart Rate Measurement (0x2A37)   Notify
 *   Battery (0x180F)           -> Battery Level (0x2A19)            Read, Notify
 *   Wearable Activity (custom, base 6e400001-b5a3-f393-e0a9-e50e24dcca9e)
 *       -> Step Count      (...002)  Notify
 *       -> Device Status   (...003)  Notify
 *       -> Control Point   (...004)  Write, Notify (responses)
 *
 * Reference pattern (ble_gatt_svc_def table, access_cb dispatch, GAP
 * event switch) taken from ESP-IDF's own NimBLE examples
 * (examples/bluetooth/nimble/blehr and bleprph) rather than guessed —
 * this is the same shape Espressif's official Heart Rate peripheral
 * example uses for the standard HR service.
 */
#include "adapters/ble_gatt_server.h"

#include <string.h>

#include "esp_log.h"
#include "esp_timer.h"
#include "host/ble_hs.h"
#include "host/ble_uuid.h"
#include "host/util/util.h"
#include "services/gap/ble_svc_gap.h"
#include "services/gatt/ble_svc_gatt.h"

static const char *TAG = "ble_gatt_server";

/* How long to wait after connecting before requesting a wider connection
 * interval (below) -- long enough that a real central's initial GATT
 * setup (service discovery + enabling all five characteristics' CCCDs)
 * has already finished at whatever fast interval it started the
 * connection with, so this optimization for steady-state power never
 * fights the interval that setup itself benefits from. */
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

/* --- State -------------------------------------------------------------
 * A single connection at a time (CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1,
 * sdkconfig.defaults) — matches this project's one-device-one-app scope
 * everywhere else (docs/01 §6 lean-v1 decision).
 */
static uint16_t conn_handle = BLE_HS_CONN_HANDLE_NONE;
static uint8_t own_addr_type;
static esp_timer_handle_t conn_param_update_timer;

static uint16_t hr_measurement_handle;
static uint16_t battery_level_handle;
static uint16_t step_count_handle;
static uint16_t device_status_handle;
static uint16_t control_point_handle;

/* Last known value per notify characteristic, so a READ_CHR access
 * (only Battery declares BLE_GATT_CHR_F_READ, but this costs nothing to
 * keep for all of them) returns real data instead of zeros. */
static heart_rate_reading_t last_heart_rate = {0};
static battery_reading_t last_battery = {100, 0};
static step_reading_t last_step = {0};
static device_status_reading_t last_device_status = {DEVICE_STATUS_IDLE, 0};

static control_write_handler_t control_write_handler = NULL;
static connection_event_handler_t connection_event_handler = NULL;

/* --- Encoding: exact per-characteristic layout from docs/03 §4.1,
 * little-endian, plus the seq extension (§4.3). No characteristic-ID
 * framing byte here — see the "one real difference" note in the header.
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

/* --- GATT access callbacks ---------------------------------------------
 * NimBLE calls these on both reads and writes of a characteristic;
 * ctxt->op says which. Every notify-only characteristic here still
 * needs *a* callback (NimBLE requires one per characteristic def) even
 * though nothing currently reads them over BLE — they just serve the
 * cached last-known value.
 */
static int access_heart_rate(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    uint8_t buf[4];
    uint16_t len;
    encode_heart_rate(&last_heart_rate, buf, &len);
    int rc = os_mbuf_append(ctxt->om, buf, len);
    return rc == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
}

static int access_battery(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    uint8_t buf[3];
    uint16_t len;
    encode_battery(&last_battery, buf, &len);
    int rc = os_mbuf_append(ctxt->om, buf, len);
    return rc == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
}

static int access_step_count(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    uint8_t buf[8];
    uint16_t len;
    encode_step_count(&last_step, buf, &len);
    int rc = os_mbuf_append(ctxt->om, buf, len);
    return rc == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
}

static int access_device_status(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    uint8_t buf[3];
    uint16_t len;
    encode_device_status(&last_device_status, buf, &len);
    int rc = os_mbuf_append(ctxt->om, buf, len);
    return rc == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
}

static int access_control_point(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    if (ctxt->op != BLE_GATT_ACCESS_OP_WRITE_CHR) {
        /* Control Point is write-only from the central's side; nothing
         * to serve on a read. */
        return BLE_ATT_ERR_READ_NOT_PERMITTED;
    }

    uint16_t payload_len = OS_MBUF_PKTLEN(ctxt->om);
    if (payload_len < 1 || payload_len > 32) {
        ESP_LOGW(TAG, "control write rejected: bad length %d", payload_len);
        return BLE_ATT_ERR_UNLIKELY;
    }

    uint8_t raw[32];
    int rc = ble_hs_mbuf_to_flat(ctxt->om, raw, sizeof(raw), &payload_len);
    if (rc != 0) {
        return BLE_ATT_ERR_UNLIKELY;
    }

    control_opcode_t opcode = (control_opcode_t)raw[0];
    const uint8_t *params = &raw[1];
    uint16_t params_len = payload_len - 1;

    control_result_t result = {.success = false, .message = "no handler"};
    if (control_write_handler != NULL) {
        result = control_write_handler(opcode, params, params_len);
    }

    /* Respond via notification on the Control Point's own handle — a
     * real "command/response over the same characteristic" pattern,
     * same as Cycling Power's Control Point (docs/03 §4.5's precedent),
     * not a bespoke invention. Silently does nothing if the central
     * isn't subscribed to Control Point notifications; that's a client
     * bug (sending a control write without subscribing first), not
     * something this adapter should paper over. */
    uint8_t response[3 + CONTROL_RESULT_MESSAGE_MAX];
    uint16_t response_len;
    encode_control_response(opcode, &result, response, &response_len);
    if (conn_handle != BLE_HS_CONN_HANDLE_NONE) {
        struct os_mbuf *om = ble_hs_mbuf_from_flat(response, response_len);
        ble_gatts_notify_custom(conn_handle, control_point_handle, om);
    }

    return 0;
}

/* --- GATT table --------------------------------------------------------
 */
static const struct ble_gatt_svc_def gatt_svr_svcs[] = {
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = BLE_UUID16_DECLARE(GATT_HRS_UUID),
        .characteristics = (struct ble_gatt_chr_def[]){
            {
                .uuid = BLE_UUID16_DECLARE(GATT_HRS_MEASUREMENT_UUID),
                .access_cb = access_heart_rate,
                .val_handle = &hr_measurement_handle,
                .flags = BLE_GATT_CHR_F_NOTIFY,
            },
            {0},
        },
    },
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = BLE_UUID16_DECLARE(GATT_BAS_UUID),
        .characteristics = (struct ble_gatt_chr_def[]){
            {
                .uuid = BLE_UUID16_DECLARE(GATT_BAS_LEVEL_UUID),
                .access_cb = access_battery,
                .val_handle = &battery_level_handle,
                .flags = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_NOTIFY,
            },
            {0},
        },
    },
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = &wearable_activity_svc_uuid.u,
        .characteristics = (struct ble_gatt_chr_def[]){
            {
                .uuid = &step_count_chr_uuid.u,
                .access_cb = access_step_count,
                .val_handle = &step_count_handle,
                .flags = BLE_GATT_CHR_F_NOTIFY,
            },
            {
                .uuid = &device_status_chr_uuid.u,
                .access_cb = access_device_status,
                .val_handle = &device_status_handle,
                /* READ added 2026-07-31: NOTIFY-only meant the one real
                 * status transition central apps actually need on connect
                 * (CONNECTED->STREAMING, fired synchronously from
                 * BLE_GAP_EVENT_CONNECT in this file's connection_event_handler
                 * caller) was silently dropped by the stack every time -- it
                 * fires before any central has had a chance to subscribe.
                 * access_device_status/last_device_status already existed
                 * specifically to serve a read (see the comment above their
                 * declaration), but this flag was the missing half; only
                 * Battery had it. Confirmed live: a real central
                 * (companion-app-native) read "Reading is not permitted"
                 * attempting exactly this before the fix. */
                .flags = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_NOTIFY,
            },
            {
                .uuid = &control_point_chr_uuid.u,
                .access_cb = access_control_point,
                .val_handle = &control_point_handle,
                /* WRITE_NO_RSP added 2026-07-31: only WRITE (with-response)
                 * was declared, but BleTransportNative.js calls
                 * writeWithoutResponse() -- CoreBluetooth enforces a
                 * characteristic's advertised write-type support on the
                 * client side, so a write-without-response against a
                 * characteristic that never declared that property
                 * silently never reaches the wire at all. Confirmed live:
                 * every setActivityMode tap timed out waiting for a
                 * response ("no response ... within 3000ms") because
                 * access_control_point's write callback was never invoked
                 * in the first place -- not a decode bug, not a missing
                 * response, the write itself never arrived. */
                .flags = BLE_GATT_CHR_F_WRITE | BLE_GATT_CHR_F_WRITE_NO_RSP | BLE_GATT_CHR_F_NOTIFY,
            },
            {0},
        },
    },
    {0},
};

/* --- Advertising ---------------------------------------------------- */
static void start_advertising(void)
{
    struct ble_gap_adv_params adv_params;
    struct ble_hs_adv_fields fields;
    memset(&fields, 0, sizeof(fields));

    fields.flags = BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP;
    fields.tx_pwr_lvl_is_present = 1;
    fields.tx_pwr_lvl = BLE_HS_ADV_TX_PWR_LVL_AUTO;

    const char *name = ble_svc_gap_device_name();
    fields.name = (uint8_t *)name;
    fields.name_len = strlen(name);
    fields.name_is_complete = 1;

    int rc = ble_gap_adv_set_fields(&fields);
    if (rc != 0) {
        ESP_LOGE(TAG, "error setting advertisement fields; rc=%d", rc);
        return;
    }

    memset(&adv_params, 0, sizeof(adv_params));
    adv_params.conn_mode = BLE_GAP_CONN_MODE_UND;
    adv_params.disc_mode = BLE_GAP_DISC_MODE_GEN;

    extern int ble_gatt_server_gap_event(struct ble_gap_event *event, void *arg);
    rc = ble_gap_adv_start(own_addr_type, NULL, BLE_HS_FOREVER, &adv_params,
                            ble_gatt_server_gap_event, NULL);
    if (rc != 0) {
        ESP_LOGE(TAG, "error enabling advertisement; rc=%d", rc);
    }
}

/* --- GAP events ---------------------------------------------------------
 * Every case here is a distinct, real event a BLE central/peripheral
 * connection actually generates — this switch *is* "understand every
 * event in the BLE connection lifecycle" made concrete, not a diagram.
 * Mapped to the real-world test plan (docs/03 §8, once written):
 *
 *   DISCONNECT with reason=BLE_HS_ETIMEOUT  -> supervision timeout: the
 *       device moved out of range, or interference held the link down
 *       long enough that no packets got through before the connection
 *       supervision timer expired. This is the event the "walk away" /
 *       "microwave running nearby" tests are actually watching for.
 *   DISCONNECT with other reasons           -> explicit termination
 *       (e.g. the central disconnected on purpose) or a local radio
 *       reset (the "device turns off" test — see it from the SDK side
 *       as a clean disconnect if the ESP32 has time to send one, or as
 *       a timeout if power just cuts, same as any real peripheral).
 *   CONN_UPDATE                              -> connection interval /
 *       latency renegotiated mid-connection — normal, not an error;
 *       logged so it's visible during interference testing (aggressive
 *       parameter renegotiation is itself a sign of a marginal link).
 */
/* Fires CONN_PARAM_UPDATE_DELAY_US after a connect — requests a wider
 * connection interval than whatever fast default the central proposed
 * for the initial connect/discovery burst. Real actual traffic here is
 * small (three ~4-20 byte notifications), fired once a second, so a
 * tight interval bought nothing but extra radio-on time once past
 * setup. 80-100 units (100-125ms, 1.25ms/unit) is comfortably under the
 * 1Hz tick with margin, not a guess: itvl_max must clear latency=0's
 * zero-skip requirement and still land well inside the 1000ms tick
 * period. This is a request, not a guarantee — the central can reject
 * or counter-propose (BLE_GAP_EVENT_CONN_UPDATE below logs whatever
 * interval is actually negotiated), matching how a real production
 * wearable would trade initial-pairing speed for steady-state battery
 * life rather than picking one interval for the whole connection. */
static void request_slower_conn_params(void *arg)
{
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return; /* disconnected before this fired -- nothing to update */
    }
    struct ble_gap_upd_params conn_params = {
        .itvl_min = 80,
        .itvl_max = 100,
        .latency = 0,
        .supervision_timeout = 400,
        .min_ce_len = 0,
        .max_ce_len = 0,
    };
    int rc = ble_gap_update_params(conn_handle, &conn_params);
    if (rc != 0) {
        ESP_LOGW(TAG, "connection param update request failed; rc=%d", rc);
    }
}

int ble_gatt_server_gap_event(struct ble_gap_event *event, void *arg)
{
    switch (event->type) {
    case BLE_GAP_EVENT_CONNECT:
        ESP_LOGI(TAG, "connect %s; status=%d",
                 event->connect.status == 0 ? "established" : "failed", event->connect.status);
        if (event->connect.status == 0) {
            conn_handle = event->connect.conn_handle;
            if (connection_event_handler != NULL) {
                connection_event_handler(BLE_CONN_EVENT_CONNECTED);
            }
            if (conn_param_update_timer == NULL) {
                const esp_timer_create_args_t timer_args = {
                    .callback = &request_slower_conn_params,
                    .name = "conn_param_update",
                };
                ESP_ERROR_CHECK(esp_timer_create(&timer_args, &conn_param_update_timer));
            }
            esp_timer_start_once(conn_param_update_timer, CONN_PARAM_UPDATE_DELAY_US);
        } else {
            start_advertising();
        }
        return 0;

    case BLE_GAP_EVENT_DISCONNECT:
        ESP_LOGI(TAG, "disconnect; reason=0x%02x", event->disconnect.reason);
        conn_handle = BLE_HS_CONN_HANDLE_NONE;
        if (conn_param_update_timer != NULL) {
            esp_timer_stop(conn_param_update_timer); /* no-op if already fired/not running */
        }
        if (connection_event_handler != NULL) {
            connection_event_handler(BLE_CONN_EVENT_DISCONNECTED);
        }
        start_advertising();
        return 0;

    case BLE_GAP_EVENT_ADV_COMPLETE:
        ESP_LOGD(TAG, "advertising complete; restarting");
        start_advertising();
        return 0;

    case BLE_GAP_EVENT_SUBSCRIBE:
        ESP_LOGI(TAG, "subscribe event; attr_handle=%d cur_notify=%d",
                 event->subscribe.attr_handle, event->subscribe.cur_notify);
        return 0;

    case BLE_GAP_EVENT_MTU:
        ESP_LOGI(TAG, "mtu update; conn_handle=%d mtu=%d", event->mtu.conn_handle, event->mtu.value);
        return 0;

    case BLE_GAP_EVENT_CONN_UPDATE:
        ESP_LOGI(TAG, "connection params updated; status=%d", event->conn_update.status);
        return 0;

    default:
        return 0;
    }
}

/* --- NimBLE host lifecycle callbacks ------------------------------------ */
static void on_sync(void)
{
    int rc = ble_hs_util_ensure_addr(0);
    assert(rc == 0);
    rc = ble_hs_id_infer_auto(0, &own_addr_type);
    assert(rc == 0);
    start_advertising();
}

static void on_reset(int reason)
{
    ESP_LOGE(TAG, "NimBLE host reset; reason=%d", reason);
}

/* --- Public API ---------------------------------------------------------- */
void ble_gatt_server_init(control_write_handler_t on_control_write,
                           connection_event_handler_t on_conn_event)
{
    control_write_handler = on_control_write;
    connection_event_handler = on_conn_event;

    ble_hs_cfg.sync_cb = on_sync;
    ble_hs_cfg.reset_cb = on_reset;

    ble_svc_gap_init();
    ble_svc_gatt_init();

    int rc = ble_gatts_count_cfg(gatt_svr_svcs);
    assert(rc == 0);
    rc = ble_gatts_add_svcs(gatt_svr_svcs);
    assert(rc == 0);
}

void ble_gatt_server_notify_heart_rate(heart_rate_reading_t reading)
{
    last_heart_rate = reading;
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return;
    }
    uint8_t buf[4];
    uint16_t len;
    encode_heart_rate(&reading, buf, &len);
    struct os_mbuf *om = ble_hs_mbuf_from_flat(buf, len);
    ble_gatts_notify_custom(conn_handle, hr_measurement_handle, om);
}

void ble_gatt_server_notify_battery(battery_reading_t reading)
{
    last_battery = reading;
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return;
    }
    uint8_t buf[3];
    uint16_t len;
    encode_battery(&reading, buf, &len);
    struct os_mbuf *om = ble_hs_mbuf_from_flat(buf, len);
    ble_gatts_notify_custom(conn_handle, battery_level_handle, om);
}

void ble_gatt_server_notify_step_count(step_reading_t reading)
{
    last_step = reading;
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return;
    }
    uint8_t buf[8];
    uint16_t len;
    encode_step_count(&reading, buf, &len);
    struct os_mbuf *om = ble_hs_mbuf_from_flat(buf, len);
    ble_gatts_notify_custom(conn_handle, step_count_handle, om);
}

void ble_gatt_server_notify_device_status(device_status_reading_t reading)
{
    last_device_status = reading;
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return;
    }
    uint8_t buf[3];
    uint16_t len;
    encode_device_status(&reading, buf, &len);
    struct os_mbuf *om = ble_hs_mbuf_from_flat(buf, len);
    ble_gatts_notify_custom(conn_handle, device_status_handle, om);
}
