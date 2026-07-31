/* Control Point commands — the domain-level meaning of an inbound write,
 * independent of its binary encoding. Mirrors
 * firmware-simulator/domain/control.py: the adapter (ble_gatt_profile.c)
 * translates bytes into these before the application layer ever sees a
 * command, and translates a control_result_t back into bytes for the
 * response notification — domain/application here never touch bytes
 * directly, same rule as the Python simulator's application/sampling.py.
 */
#ifndef DOMAIN_CONTROL_H
#define DOMAIN_CONTROL_H

#include <stdbool.h>
#include <stdint.h>

typedef enum {
    CONTROL_OP_SET_PLAYBACK_SPEED = 0x01,
    CONTROL_OP_REQUEST_SYNC = 0x02,
    CONTROL_OP_OTA_STUB = 0x03,
    CONTROL_OP_SET_ACTIVITY_MODE = 0x04,
} control_opcode_t;

typedef enum {
    ACTIVITY_MODE_REST = 0,
    ACTIVITY_MODE_WORKOUT = 1,
    ACTIVITY_MODE_SLEEP = 2,
} activity_mode_t;

/* Kept deliberately short: opcode(1) + result(1) + length-prefix(1) +
 * message must still fit the 20-byte usable MTU when framed as a Control
 * Point notification (adapters/ble_gatt_profile.c) — same constraint
 * domain/control.py's ControlResult.message is held to in the simulator. */
#define CONTROL_RESULT_MESSAGE_MAX 16

typedef struct {
    bool success;
    char message[CONTROL_RESULT_MESSAGE_MAX];
} control_result_t;

#endif /* DOMAIN_CONTROL_H */
