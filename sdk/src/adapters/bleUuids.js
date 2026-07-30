/**
 * Real BLE service/characteristic UUIDs, shared by every real-BLE Transport
 * adapter (BleTransport.js over Web Bluetooth, BleTransportNative.js over
 * react-native-ble-plx) — must match firmware-esp32/main/adapters/
 * ble_gatt_server.c exactly, since these are what the real peripheral
 * actually advertises. Pulled out to its own file once a second real-BLE
 * adapter needed the same constants, rather than let a third copy drift.
 *
 * Expressed as full 128-bit UUID strings (the standard Bluetooth Base UUID
 * expansion for the two SIG-assigned 16-bit services/characteristics, e.g.
 * 0x180D -> 0000180d-0000-1000-8000-00805f9b34fb) rather than bare 16-bit
 * numbers: Web Bluetooth accepts either form, but react-native-ble-plx (and
 * native BLE stacks generally) only ever compare full UUID strings — using
 * one canonical form here means both adapters can share it verbatim.
 */
export const HEART_RATE_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb'
export const HEART_RATE_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb'
export const BATTERY_SERVICE = '0000180f-0000-1000-8000-00805f9b34fb'
export const BATTERY_LEVEL = '00002a19-0000-1000-8000-00805f9b34fb'
export const WEARABLE_ACTIVITY_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
export const STEP_COUNT_CHARACTERISTIC = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
export const DEVICE_STATUS_CHARACTERISTIC = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
export const CONTROL_POINT_CHARACTERISTIC = '6e400004-b5a3-f393-e0a9-e50e24dcca9e'
