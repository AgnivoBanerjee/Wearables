/* Application/use-case layer: the periodic tick that generates readings
 * and pushes them out through the adapter (adapters/ble_gatt_profile.h),
 * handling for inbound Control Point commands, and reaction to connection
 * lifecycle events. Mirrors firmware-simulator/application/sampling.py's
 * SamplingUseCase — real domain/waveform.py-equivalent signal generation
 * (domain/waveform.h), real state-machine-driven buffer-while-
 * disconnected (domain/state_machine.h, domain/buffer.h), not the
 * original placeholder's steady-value-with-wobble stand-in.
 */
#ifndef APPLICATION_SAMPLING_H
#define APPLICATION_SAMPLING_H

#include "domain/control.h"
#include "domain/models.h"

/* Starts the state machine (ADVERTISING) and the periodic tick
 * (esp_timer). Call once from app_main(), after ble_gatt_profile_init()
 * so notify calls have somewhere to go. */
void sampling_init(void);

/* Registered with ble_gatt_profile_init() as the control_write_handler_t.
 * Decodes opcode-specific params and applies them — mirrors
 * firmware-simulator/application/sampling.py's handle_control(). */
control_result_t sampling_handle_control_write(control_opcode_t opcode, const uint8_t *params,
                                                uint16_t params_len);

/* Registered with ble_gatt_profile_init() as the connection_event_handler_t.
 * Drives the connection state machine and flushes/buffers readings
 * accordingly — mirrors firmware-simulator/application/sampling.py's
 * on_client_connected()/on_client_disconnected(). */
void sampling_handle_connection_event(ble_conn_event_t event);

#endif /* APPLICATION_SAMPLING_H */
