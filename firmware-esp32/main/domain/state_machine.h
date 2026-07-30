/* Connection state machine — mirrors firmware-simulator/domain/
 * state_machine.py exactly: only the listed transitions are legal, and an
 * illegal one is a real bug, not something to paper over.
 *
 * Richer than device_status_t (the wire enum in domain/models.h): adds
 * CONN_STATUS_DISCONNECTED, a genuine transitional state a connection
 * passes through but that's never itself notified over BLE — models.h's
 * own header comment already explains why DEVICE_STATUS has no
 * DISCONNECTED wire code. state_machine_to_wire() enforces that by
 * construction: every caller transitions on to RECONNECTING before
 * emitting a status reading (application/sampling.c), same invariant the
 * Python simulator's on_client_disconnected() keeps.
 *
 * IDLE is unused in v1, same as the Python simulator: this firmware's
 * powered-on lifetime starts already ADVERTISING (sampling_init()).
 */
#ifndef DOMAIN_STATE_MACHINE_H
#define DOMAIN_STATE_MACHINE_H

#include <stdbool.h>

#include "domain/models.h"

typedef enum {
    CONN_STATUS_IDLE = 0,
    CONN_STATUS_ADVERTISING = 1,
    CONN_STATUS_CONNECTED = 2,
    CONN_STATUS_STREAMING = 3,
    CONN_STATUS_DISCONNECTED = 4,
    CONN_STATUS_RECONNECTING = 5,
} conn_status_t;

typedef struct {
    conn_status_t status;
} connection_state_machine_t;

void state_machine_init(connection_state_machine_t *sm, conn_status_t initial);

/* Returns false (and logs) on an illegal transition, leaving status
 * unchanged — the closest C equivalent to the Python original raising
 * IllegalTransitionError: there's no exception to unwind here, but a
 * transition table violation should still be loud. */
bool state_machine_transition_to(connection_state_machine_t *sm, conn_status_t target);

/* Must never be called with CONN_STATUS_DISCONNECTED or CONN_STATUS_IDLE
 * — logs and falls back to IDLE if it is, rather than emitting a
 * fabricated wire value. */
device_status_t state_machine_to_wire(conn_status_t status);

#endif /* DOMAIN_STATE_MACHINE_H */
