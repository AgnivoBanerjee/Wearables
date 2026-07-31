/* See include/ble_peripheral_sdk.h for the component's role and design
 * rationale. This file is the generic NimBLE peripheral-role
 * implementation: GAP/GATT host bring-up, advertising, the GAP event
 * switch, a config-driven GATT table builder, and a generic per-
 * characteristic access-callback dispatcher. Nothing in this file knows
 * what a "heart rate" or a "control point" is — that's entirely the
 * caller's config (see firmware-esp32/main/adapters/ble_gatt_profile.c
 * for this project's own GATT profile, built on top of this component).
 *
 * Reviewed against a real, in-production multi-product BLE peripheral
 * SDK (Keus's k_ble_gap_peripheral.c/k_ble_gatt.c) before writing this,
 * not designed in a vacuum. Two concrete improvements adopted directly
 * from that reference, noted at their call sites below: explicit
 * rejection of a second simultaneous connection attempt, and logging the
 * actual negotiated connection parameters via ble_gap_conn_find()
 * (previously this project only logged a bare status code on
 * CONN_UPDATE, with no visibility into what interval was actually
 * negotiated). Deliberately NOT adopted from that reference: a generic
 * write/notify "pipe" characteristic pair with all real protocol
 * semantics pushed into an app-level message layer above GATT — that's
 * the right reuse strategy for a multi-product line where no one expects
 * a generic BLE scanner to recognize the device, but it would throw away
 * exactly what this project's own brief weights heavily (a real,
 * standards-aware GATT profile with meaningful per-characteristic
 * properties) — so this component stays data-driven over an arbitrary,
 * rich characteristic set instead of hardcoding one generic pair.
 */
#include "ble_peripheral_sdk.h"

#include <stdlib.h>
#include <string.h>

#include "esp_log.h"
#include "esp_timer.h"
#include "host/ble_hs.h"
#include "host/util/util.h"
#include "services/gap/ble_svc_gap.h"
#include "services/gatt/ble_svc_gatt.h"

static const char *TAG = "ble_peripheral_sdk";

/* Per-characteristic bookkeeping the generic access callback dispatches
 * through — built once at init from the caller's config, one per
 * characteristic across all services, and handed to NimBLE as each
 * ble_gatt_chr_def's own `arg` so generic_access_cb() knows which
 * product callback to invoke without needing per-characteristic
 * hardcoded access functions (the usual NimBLE example pattern). */
typedef struct {
    ble_peripheral_sdk_read_cb_t on_read;
    ble_peripheral_sdk_write_cb_t on_write;
    void *user_arg;
} chr_ctx_t;

/* A single connection at a time by design (this component's whole
 * reason to exist is a single-peripheral-role wearable-style device) --
 * enforced two ways, not just one: the build-time
 * CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1 ceiling, and (below, adopted from
 * the Keus reference) an explicit runtime rejection of a second connect
 * event, since relying on the build-time ceiling alone left a real gap:
 * if a second physical connection attempt ever did reach
 * BLE_GAP_EVENT_CONNECT, this SDK's single s_conn_handle would have been
 * silently overwritten with no graceful rejection. */
static uint16_t s_conn_handle = BLE_HS_CONN_HANDLE_NONE;
static uint8_t s_own_addr_type;
static esp_timer_handle_t s_conn_param_update_timer;
static ble_peripheral_sdk_config_t s_config;

static void start_advertising(void);
static int gap_event_handler(struct ble_gap_event *event, void *arg);

static void log_conn_desc(uint16_t conn_handle)
{
    struct ble_gap_conn_desc desc;
    if (ble_gap_conn_find(conn_handle, &desc) != 0) {
        return;
    }
    /* Adopted from the Keus reference: previously this project only
     * logged a bare status code on connect/CONN_UPDATE, with no
     * visibility into what interval/latency/timeout actually got
     * negotiated -- which meant the connection-interval-widening
     * feature (below) had no way to confirm it actually worked short of
     * a packet capture. */
    ESP_LOGI(TAG,
             "conn_itvl=%d conn_latency=%d supervision_timeout=%d encrypted=%d authenticated=%d bonded=%d",
             desc.conn_itvl, desc.conn_latency, desc.supervision_timeout,
             desc.sec_state.encrypted, desc.sec_state.authenticated, desc.sec_state.bonded);
}

static int generic_access_cb(uint16_t conn_handle, uint16_t attr_handle, struct ble_gatt_access_ctxt *ctxt,
                              void *arg)
{
    chr_ctx_t *ctx = (chr_ctx_t *)arg;

    if (ctxt->op == BLE_GATT_ACCESS_OP_READ_CHR) {
        if (ctx->on_read == NULL) {
            return BLE_ATT_ERR_READ_NOT_PERMITTED;
        }
        uint8_t buf[BLE_PERIPHERAL_SDK_MAX_ATTR_LEN];
        uint16_t len = 0;
        ctx->on_read(ctx->user_arg, buf, &len, sizeof(buf));
        int rc = os_mbuf_append(ctxt->om, buf, len);
        return rc == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
    }

    if (ctxt->op == BLE_GATT_ACCESS_OP_WRITE_CHR) {
        if (ctx->on_write == NULL) {
            return BLE_ATT_ERR_WRITE_NOT_PERMITTED;
        }
        uint16_t payload_len = OS_MBUF_PKTLEN(ctxt->om);
        if (payload_len > BLE_PERIPHERAL_SDK_MAX_ATTR_LEN) {
            ESP_LOGW(TAG, "write rejected: %d bytes exceeds max %d", payload_len, BLE_PERIPHERAL_SDK_MAX_ATTR_LEN);
            return BLE_ATT_ERR_UNLIKELY;
        }
        uint8_t raw[BLE_PERIPHERAL_SDK_MAX_ATTR_LEN];
        int rc = ble_hs_mbuf_to_flat(ctxt->om, raw, sizeof(raw), &payload_len);
        if (rc != 0) {
            return BLE_ATT_ERR_UNLIKELY;
        }

        uint8_t response[BLE_PERIPHERAL_SDK_MAX_ATTR_LEN];
        uint16_t response_len = 0;
        int att_rc = ctx->on_write(ctx->user_arg, raw, payload_len, response, &response_len, sizeof(response));
        if (att_rc != 0) {
            return att_rc;
        }
        if (response_len > 0) {
            ble_peripheral_sdk_notify(attr_handle, response, response_len);
        }
        return 0;
    }

    return BLE_ATT_ERR_UNLIKELY;
}

void ble_peripheral_sdk_notify(uint16_t attr_handle, const uint8_t *data, uint16_t len)
{
    if (s_conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return;
    }
    struct os_mbuf *om = ble_hs_mbuf_from_flat(data, len);
    if (om == NULL) {
        ESP_LOGE(TAG, "failed to allocate mbuf for notify; handle=%d len=%d", attr_handle, len);
        return;
    }
    int rc = ble_gatts_notify_custom(s_conn_handle, attr_handle, om);
    if (rc != 0) {
        ESP_LOGW(TAG, "notify failed; handle=%d rc=%d", attr_handle, rc);
    }
}

static void request_conn_param_update(void *arg)
{
    if (s_conn_handle == BLE_HS_CONN_HANDLE_NONE) {
        return; /* disconnected before this fired -- nothing to update */
    }
    struct ble_gap_upd_params params = {
        .itvl_min = s_config.conn_itvl_min,
        .itvl_max = s_config.conn_itvl_max,
        .latency = s_config.conn_latency,
        .supervision_timeout = s_config.conn_supervision_timeout,
        .min_ce_len = 0,
        .max_ce_len = 0,
    };
    int rc = ble_gap_update_params(s_conn_handle, &params);
    if (rc != 0) {
        ESP_LOGW(TAG, "connection param update request failed; rc=%d", rc);
    }
}

static int gap_event_handler(struct ble_gap_event *event, void *arg)
{
    switch (event->type) {
    case BLE_GAP_EVENT_CONNECT:
        ESP_LOGI(TAG, "connect %s; status=%d",
                 event->connect.status == 0 ? "established" : "failed", event->connect.status);
        if (event->connect.status == 0) {
            if (s_conn_handle != BLE_HS_CONN_HANDLE_NONE) {
                /* Adopted from the Keus reference (k_ble_gap_peripheral.c):
                 * explicitly reject a second simultaneous connection
                 * rather than relying only on the build-time
                 * CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1 ceiling. */
                ESP_LOGW(TAG, "rejecting second connection attempt (already connected)");
                ble_gap_terminate(event->connect.conn_handle, BLE_ERR_CONN_LIMIT);
                return 0;
            }
            s_conn_handle = event->connect.conn_handle;
            log_conn_desc(s_conn_handle);
            if (s_config.on_conn_event != NULL) {
                s_config.on_conn_event(BLE_PERIPHERAL_SDK_CONN_CONNECTED);
            }
            if (s_config.conn_param_update_delay_us > 0) {
                if (s_conn_param_update_timer == NULL) {
                    const esp_timer_create_args_t timer_args = {
                        .callback = &request_conn_param_update,
                        .name = "conn_param_update",
                    };
                    ESP_ERROR_CHECK(esp_timer_create(&timer_args, &s_conn_param_update_timer));
                }
                esp_timer_start_once(s_conn_param_update_timer, s_config.conn_param_update_delay_us);
            }
        } else {
            start_advertising();
        }
        return 0;

    case BLE_GAP_EVENT_DISCONNECT:
        ESP_LOGI(TAG, "disconnect; reason=0x%02x", event->disconnect.reason);
        s_conn_handle = BLE_HS_CONN_HANDLE_NONE;
        if (s_conn_param_update_timer != NULL) {
            esp_timer_stop(s_conn_param_update_timer); /* no-op if already fired/not running */
        }
        if (s_config.on_conn_event != NULL) {
            s_config.on_conn_event(BLE_PERIPHERAL_SDK_CONN_DISCONNECTED);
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
        if (event->conn_update.status == 0) {
            log_conn_desc(event->conn_update.conn_handle);
        }
        return 0;

    default:
        return 0;
    }
}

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

    rc = ble_gap_adv_start(s_own_addr_type, NULL, BLE_HS_FOREVER, &adv_params, gap_event_handler, NULL);
    if (rc != 0) {
        ESP_LOGE(TAG, "error enabling advertisement; rc=%d", rc);
    }
}

static void on_sync(void)
{
    int rc = ble_hs_util_ensure_addr(0);
    assert(rc == 0);
    rc = ble_hs_id_infer_auto(0, &s_own_addr_type);
    assert(rc == 0);
    start_advertising();
}

static void on_reset(int reason)
{
    ESP_LOGE(TAG, "NimBLE host reset; reason=%d", reason);
}

void ble_peripheral_sdk_init(const ble_peripheral_sdk_config_t *config)
{
    s_config = *config;

    ble_hs_cfg.sync_cb = on_sync;
    ble_hs_cfg.reset_cb = on_reset;

    ble_svc_gap_init();
    ble_svc_gatt_init();

    int rc = ble_svc_gap_device_name_set(config->device_name);
    assert(rc == 0);

    /* Build a real, heap-allocated NimBLE service/characteristic table
     * from the caller's data-driven config. This is the one thing a
     * fixed compile-time `static const struct ble_gatt_svc_def[]` (the
     * usual NimBLE example pattern, and this project's own pre-SDK
     * code) can't do -- and it's exactly what makes this component
     * reusable by a product with a totally different characteristic set
     * without touching this file at all. Heap-allocated and never
     * freed: NimBLE keeps pointers into this table for the process's
     * whole lifetime, same requirement a static const table has. */
    size_t total_chrs = 0;
    for (size_t s = 0; s < config->service_count; s++) {
        total_chrs += config->services[s].characteristic_count;
    }

    chr_ctx_t *ctx_pool = calloc(total_chrs, sizeof(chr_ctx_t));
    assert(ctx_pool != NULL);

    struct ble_gatt_svc_def *svc_defs = calloc(config->service_count + 1, sizeof(struct ble_gatt_svc_def));
    assert(svc_defs != NULL);

    size_t ctx_i = 0;
    for (size_t s = 0; s < config->service_count; s++) {
        const ble_peripheral_sdk_service_t *svc = &config->services[s];
        struct ble_gatt_chr_def *chr_defs =
            calloc(svc->characteristic_count + 1, sizeof(struct ble_gatt_chr_def));
        assert(chr_defs != NULL);

        for (size_t c = 0; c < svc->characteristic_count; c++) {
            const ble_peripheral_sdk_characteristic_t *chr = &svc->characteristics[c];
            chr_ctx_t *ctx = &ctx_pool[ctx_i++];
            ctx->on_read = chr->on_read;
            ctx->on_write = chr->on_write;
            ctx->user_arg = chr->user_arg;

            chr_defs[c].uuid = chr->uuid;
            chr_defs[c].access_cb = generic_access_cb;
            chr_defs[c].arg = ctx;
            chr_defs[c].val_handle = chr->out_handle;
            chr_defs[c].flags = chr->properties;
        }
        /* chr_defs[characteristic_count] is left zeroed by calloc --
         * exactly the {0} sentinel NimBLE's table format requires. */

        svc_defs[s].type = BLE_GATT_SVC_TYPE_PRIMARY;
        svc_defs[s].uuid = svc->uuid;
        svc_defs[s].characteristics = chr_defs;
    }
    /* svc_defs[service_count] similarly left zeroed as the services
     * array's own {0} sentinel. */

    rc = ble_gatts_count_cfg(svc_defs);
    assert(rc == 0);
    rc = ble_gatts_add_svcs(svc_defs);
    assert(rc == 0);
}
