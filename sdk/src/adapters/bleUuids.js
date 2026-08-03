/**
 * Real BLE service/characteristic UUIDs, used by BleTransportNative.js —
 * must match firmware-esp32/main/adapters/ble_gatt_profile.c exactly,
 * since these are what the real peripheral actually advertises. Kept in
 * its own file (rather than inlined in BleTransportNative.js) from when
 * a second real-BLE adapter (a Web Bluetooth transport, since removed —
 * it never had a real consumer) shared the same constants.
 *
 * Expressed as full 128-bit UUID strings (the standard Bluetooth Base UUID
 * expansion for the two SIG-assigned 16-bit services/characteristics, e.g.
 * 0x180D -> 0000180d-0000-1000-8000-00805f9b34fb) rather than bare 16-bit
 * numbers: native BLE stacks generally only ever compare full UUID
 * strings, unlike Web Bluetooth which also accepts the short form.
 */
export const HEART_RATE_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb'
export const HEART_RATE_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb'
export const BATTERY_SERVICE = '0000180f-0000-1000-8000-00805f9b34fb'
export const BATTERY_LEVEL = '00002a19-0000-1000-8000-00805f9b34fb'
export const WEARABLE_ACTIVITY_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
export const STEP_COUNT_CHARACTERISTIC = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
export const DEVICE_STATUS_CHARACTERISTIC = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
export const CONTROL_POINT_CHARACTERISTIC = '6e400004-b5a3-f393-e0a9-e50e24dcca9e'
