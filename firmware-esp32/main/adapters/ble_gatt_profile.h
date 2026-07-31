/* Adapter: this project's actual GATT profile — the product-specific
 * layer built on top of the generic, reusable ble_peripheral_sdk
 * component (components/ble_peripheral_sdk/). Owns the exact same
 * protocol as firmware-simulator/adapters/gatt_codec.py + docs/03 §4
 * (same service/characteristic UUIDs, same byte layouts, same MTU=20
 * ceiling) so the SDK's decode logic doesn't need to know or care
 * whether it's talking to the mock WebSocket transport or this real one.
 *
 * What lives here vs. in ble_peripheral_sdk: this file owns the UUIDs,
 * the wire byte layout of every characteristic's value, and what an
 * inbound Control Point write means — everything the generic component
 * has no opinion on. ble_peripheral_sdk owns the NimBLE plumbing (GAP
 * bring-up, advertising, the GATT-table-from-config builder, the generic
 * access-callback dispatch, the connection-interval-widening mechanism).
 * A second, different BLE peripheral product would replace this file
 * entirely while reusing that component unchanged.
 *
 * One real difference from the mock transport, worth being explicit
 * about: gatt_codec.py's `_frame()` prefixes every message with a
 * 1-byte characteristic ID, because the mock transport multiplexes every
 * characteristic over one WebSocket. Real BLE never needs that — the ATT
 * protocol already identifies which characteristic a notification is
 * for by its handle (implicit from which characteristic you subscribed
 * to). So this adapter's payloads are exactly the per-characteristic
 * layout from docs/03 §4.1 plus the seq extension — no characteristic-ID
 * byte anywhere here.
 */
#ifndef ADAPTERS_BLE_GATT_PROFILE_H
#define ADAPTERS_BLE_GATT_PROFILE_H

#include "domain/control.h"
#include "domain/models.h"

/* Port-like callback the application layer registers to handle inbound
 * Control Point writes. This adapter decodes the raw bytes into
 * (opcode, params) and calls this handler with them already parsed as
 * far as the wire format goes — mirrors the direction of
 * firmware-simulator's ConnectionEvents port (adapter -> application,
 * application never touches bytes). The *meaning* of params (e.g. the
 * float multiplier for SET_PLAYBACK_SPEED) is still decoded on the
 * application side, same split as domain/control.py's dataclasses being
 * constructed in gatt_codec.py but interpreted in application/sampling.py. */
typedef control_result_t (*control_write_handler_t)(
    control_opcode_t opcode, const uint8_t *params, uint16_t params_len);

/* Port-like callback for the raw NimBLE connect/disconnect GAP events —
 * this adapter only detects that the single supported connection came up
 * or went down; deciding what that means for device state (CONNECTED vs.
 * STREAMING, DISCONNECTED vs. RECONNECTING) and whether to flush buffered
 * readings is the application layer's job (application/sampling.c), same
 * direction as control_write_handler_t above. */
typedef void (*connection_event_handler_t)(ble_conn_event_t event);

/* Sets up this project's real GATT profile (Heart Rate, Battery,
 * Wearable Activity services) on top of ble_peripheral_sdk, and starts
 * advertising once the NimBLE host syncs. Call once from app_main(),
 * before nimble_port_freertos_init(). */
void ble_gatt_profile_init(control_write_handler_t on_control_write,
                            connection_event_handler_t on_conn_event);

/* Called by the application layer once per new reading. Each is a no-op
 * (returns quietly) if nothing is currently subscribed to that
 * characteristic — real BLE peripherals notify "into the void" exactly
 * like this; there's no error for "nobody's listening." */
void ble_gatt_profile_notify_heart_rate(heart_rate_reading_t reading);
void ble_gatt_profile_notify_battery(battery_reading_t reading);
void ble_gatt_profile_notify_step_count(step_reading_t reading);
void ble_gatt_profile_notify_device_status(device_status_reading_t reading);

#endif /* ADAPTERS_BLE_GATT_PROFILE_H */
