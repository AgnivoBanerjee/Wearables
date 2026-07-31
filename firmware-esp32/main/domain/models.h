/* Value shapes this firmware produces, over real BLE.
 *
 * Mirrors firmware-simulator/domain/models.py exactly — same fields, same
 * per-characteristic `seq`, same DeviceStatus enum (minus DISCONNECTED,
 * which has no wire code there either: by definition no connected client
 * is ever present to observe it). Domain owns *what a reading means*;
 * the wire encoding is the adapter's job (adapters/ble_gatt_profile.c),
 * same split as the Python simulator.
 *
 * No dynamic allocation, no variable-length fields — fixed-shape structs
 * only. On a memory-constrained MCU this isn't a style preference the way
 * it was in the Python simulator (docs/03 §7); it's a real constraint.
 */
#ifndef DOMAIN_MODELS_H
#define DOMAIN_MODELS_H

#include <stdint.h>

typedef enum {
    DEVICE_STATUS_IDLE = 0,
    DEVICE_STATUS_ADVERTISING = 1,
    DEVICE_STATUS_CONNECTED = 2,
    DEVICE_STATUS_STREAMING = 3,
    DEVICE_STATUS_RECONNECTING = 4,
} device_status_t;

/* What the GAP layer detected happening to the single connection this
 * firmware supports (CONFIG_BT_NIMBLE_MAX_CONNECTIONS=1) — the adapter
 * (adapters/ble_gatt_profile.c) only ever detects raw NimBLE connect/
 * disconnect events; deciding what that *means* for device state
 * (CONNECTED vs STREAMING, DISCONNECTED vs RECONNECTING) is the
 * application layer's job (application/sampling.c), same adapter/
 * application split as control_opcode_t in domain/control.h. */
typedef enum {
    BLE_CONN_EVENT_CONNECTED,
    BLE_CONN_EVENT_DISCONNECTED,
} ble_conn_event_t;

typedef struct {
    uint8_t value; /* bpm — BLE SIG uint8 format, valid while <= 255 */
    uint16_t seq;
} heart_rate_reading_t;

typedef struct {
    uint8_t percent; /* 0-100 */
    uint16_t seq;
} battery_reading_t;

typedef struct {
    uint32_t cumulative;
    int16_t delta;
    uint16_t seq;
} step_reading_t;

typedef struct {
    device_status_t status;
    uint16_t seq;
} device_status_reading_t;

#endif /* DOMAIN_MODELS_H */
