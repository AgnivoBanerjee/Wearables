/**
 * Domain models — the shape of a decoded reading, independent of how it
 * arrived on the wire. Structurally the same fields as the firmware's own
 * domain/models.h (HeartRateReading, StepReading, BatteryLevel,
 * DeviceStatusReading), with one honest difference: firmware's models
 * carry `device_id` and `ts` because firmware *generates* a reading with
 * both already known at creation time. These shapes describe what
 * actually arrives over the wire, where neither is present — `deviceId`
 * is implicit in which connection you're on, and `ts` isn't transmitted
 * at all (real BLE notifications aren't timestamped; a receiver stamps
 * its own arrival time, done downstream by WearableClient at decode
 * time, not here).
 *
 * Plain factory functions, not classes: this project deliberately isn't
 * using TypeScript, so there's no compiled type to enforce a shape.
 * These exist so adapters/protocol.js (the byte-level translator)
 * constructs a reading through one shared definition instead of
 * inventing the shape itself as a side effect of parsing bytes — the
 * same relationship gatt_codec.py (adapter) has with domain/models.py
 * on the firmware side.
 */

/**
 * @typedef {Object} HeartRateReading
 * @property {'heartRate'} type
 * @property {number} bpm
 * @property {number} seq
 */
export function heartRateReading(bpm, seq) {
  return { type: 'heartRate', bpm, seq }
}

/**
 * @typedef {Object} BatteryLevelReading
 * @property {'batteryLevel'} type
 * @property {number} percent
 * @property {boolean} isLow
 * @property {number} seq
 */
export function batteryLevelReading(percent, seq) {
  return { type: 'batteryLevel', percent, isLow: percent <= 15, seq }
}

/**
 * @typedef {Object} StepCountReading
 * @property {'stepCount'} type
 * @property {number} cumulative
 * @property {number} delta
 * @property {number} seq
 */
export function stepCountReading(cumulative, delta, seq) {
  return { type: 'stepCount', cumulative, delta, seq }
}

/**
 * @typedef {Object} StatusChangeReading
 * @property {'statusChange'} type
 * @property {string} status
 * @property {number} seq
 */
export function statusChangeReading(status, seq) {
  return { type: 'statusChange', status, seq }
}
