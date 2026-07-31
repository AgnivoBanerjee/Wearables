/* ble_peripheral_sdk — a reusable NimBLE GATT/GAP peripheral-role library.
 *
 * The idea: a real product firmware team building a *second* wearable
 * (or any other single-connection BLE peripheral) should be able to link
 * this component, hand it a device name and a data-driven list of
 * services/characteristics, and get a fully working advertise/connect/
 * serve/notify GATT server with zero copy-pasted NimBLE boilerplate —
 * only their own characteristic table and read/write callbacks are
 * product-specific.
 *
 * What's generic here (this file): GAP/GATT host bring-up, advertising
 * (start/restart/stop, undirected/general-discoverable), the full GAP
 * event switch (connect/disconnect/subscribe/MTU/conn-update, including
 * rejecting a second simultaneous connection attempt explicitly rather
 * than relying only on CONFIG_BT_NIMBLE_MAX_CONNECTIONS), a generic
 * per-characteristic access-callback dispatcher (built from the caller's
 * config at init time, not a fixed compile-time table), and an optional
 * post-connect connection-interval-widening request (fast interval for
 * setup, wider for steady-state power — a mechanism any peripheral with
 * a low-bandwidth periodic workload can reuse; the actual interval
 * values are product-supplied config, not hardcoded here).
 *
 * What's deliberately NOT here, product code must supply instead: the
 * actual service/characteristic UUIDs and their meaning, the wire byte
 * layout of any characteristic's value, and what an inbound write means
 * business-wise. This SDK moves bytes; it has no opinion on what they
 * mean — see firmware-esp32/main/adapters/ble_gatt_profile.c for this
 * project's own GATT profile, built on top of this component.
 *
 * Deliberately scoped to the peripheral role only (advertise + accept
 * one connection + serve a GATT table) — this firmware never plays the
 * BLE central role, so there's no scan/connect-to-a-remote-peripheral
 * API here. A central-role sibling module would be a real, separate
 * piece of reusable infrastructure if a future product needed it, not
 * something to speculatively build now with zero current consumer.
 */
#ifndef BLE_PERIPHERAL_SDK_H
#define BLE_PERIPHERAL_SDK_H

#include <stddef.h>
#include <stdint.h>

#include "host/ble_uuid.h"

#ifdef __cplusplus
extern "C" {
#endif

/* Generous enough for this project's largest real payload (a Control
 * Point response: opcode + result + length-prefix + a short message,
 * comfortably under 32 bytes) while still cheap to stack-allocate twice
 * per access callback. A product needing larger single values (this
 * project's MTU=20-ceiling protocol never does) would need a larger
 * limit here — a real, load-bearing constant, not a guess. */
#define BLE_PERIPHERAL_SDK_MAX_ATTR_LEN 32

typedef enum {
    BLE_PERIPHERAL_SDK_CONN_CONNECTED,
    BLE_PERIPHERAL_SDK_CONN_DISCONNECTED,
} ble_peripheral_sdk_conn_event_t;

/* Called on a READ_CHR access. Write up to out_buf_size bytes into
 * out_buf and set *out_len; a characteristic with no _READ property
 * never has this called (NimBLE itself won't route a read to a
 * characteristic that didn't declare it — no need to guard here). */
typedef void (*ble_peripheral_sdk_read_cb_t)(void *user_arg, uint8_t *out_buf, uint16_t *out_len,
                                              uint16_t out_buf_size);

/* Called on a WRITE_CHR access with the raw payload (data/len). If this
 * characteristic also has _NOTIFY, writing a non-zero *response_len
 * makes the SDK notify that response back on this same characteristic
 * once the callback returns — the real "Control Point" pattern (command
 * and response share one characteristic), matching real profiles like
 * Cycling Power's rather than inventing a bespoke command channel.
 * Return a BLE_ATT_ERR_* code to reject the write at the ATT layer
 * itself (0 = accepted); a non-zero return skips any response. */
typedef int (*ble_peripheral_sdk_write_cb_t)(void *user_arg, const uint8_t *data, uint16_t len,
                                              uint8_t *response, uint16_t *response_len,
                                              uint16_t response_buf_size);

typedef struct {
    const ble_uuid_t *uuid;
    uint16_t properties; /* BLE_GATT_CHR_F_* flags — product decides Read/Write/WriteNoRsp/Notify */
    ble_peripheral_sdk_read_cb_t on_read;   /* NULL if properties has no _READ flag */
    ble_peripheral_sdk_write_cb_t on_write; /* NULL if properties has no _WRITE/_WRITE_NO_RSP flag */
    void *user_arg;                        /* passed back to on_read/on_write verbatim */
    uint16_t *out_handle;                  /* SDK writes the registered attribute handle here — pass it to ble_peripheral_sdk_notify() later */
} ble_peripheral_sdk_characteristic_t;

typedef struct {
    const ble_uuid_t *uuid;
    const ble_peripheral_sdk_characteristic_t *characteristics;
    size_t characteristic_count;
} ble_peripheral_sdk_service_t;

typedef void (*ble_peripheral_sdk_conn_event_cb_t)(ble_peripheral_sdk_conn_event_t event);

typedef struct {
    const char *device_name;
    const ble_peripheral_sdk_service_t *services;
    size_t service_count;
    ble_peripheral_sdk_conn_event_cb_t on_conn_event; /* may be NULL if the product doesn't care */

    /* Optional post-connect connection-interval-widening request (0 =
     * disabled entirely, peripheral never asks for a different interval
     * than whatever the central proposed for the whole connection). See
     * this header's own top comment for why a product would want this —
     * the actual numbers are a product-specific tradeoff (how much
     * traffic, how often), not something this generic SDK should guess. */
    uint32_t conn_param_update_delay_us;
    uint16_t conn_itvl_min;
    uint16_t conn_itvl_max;
    uint16_t conn_latency;
    uint16_t conn_supervision_timeout;
} ble_peripheral_sdk_config_t;

/* Brings up the NimBLE host (GAP+GATT init), builds a real GATT server
 * from config->services (heap-allocated once, at init — the built
 * tables must outlive the whole program, matching how any NimBLE GATT
 * table works), and starts advertising under config->device_name once
 * the host syncs. Call once from app_main(), before
 * nimble_port_freertos_init(). */
void ble_peripheral_sdk_init(const ble_peripheral_sdk_config_t *config);

/* Sends a notification on the given characteristic (its out_handle from
 * config) with the given bytes. A no-op if nobody's currently connected
 * — real BLE peripherals notify "into the void" exactly like this, no
 * error for "nobody's listening," and a no-op if nobody's subscribed
 * either (NimBLE's own behavior, not something this SDK adds). */
void ble_peripheral_sdk_notify(uint16_t attr_handle, const uint8_t *data, uint16_t len);

#ifdef __cplusplus
}
#endif

#endif /* BLE_PERIPHERAL_SDK_H */
