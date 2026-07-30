/**
 * Jest manual mock for react-native-ble-manager — auto-applied by Jest for
 * any node_modules import of this package (the `__mocks__/<pkg>.js`
 * convention, no explicit jest.mock() call needed per test file).
 *
 * Needed because, unlike react-native-ble-plx (this adapter's first
 * library), react-native-ble-manager's default export is an already-
 * constructed singleton (`export default new BleManager()` in its own
 * source) — merely importing the real package throws
 * ("BleManagerModule not found") the moment any file requires it, since
 * Jest's test environment has no real native module registered under that
 * name. That happens at import time, before this app's own code runs
 * anything — App.test.tsx doesn't even trigger a BLE connection (paired
 * defaults to false), so the failure was purely from requiring the module
 * at all, not from calling one of its methods.
 */
module.exports = {
  start: jest.fn(() => Promise.resolve()),
  checkState: jest.fn(() => Promise.resolve('unknown')),
  scan: jest.fn(() => Promise.resolve()),
  stopScan: jest.fn(() => Promise.resolve()),
  connect: jest.fn(() => Promise.resolve()),
  disconnect: jest.fn(() => Promise.resolve()),
  retrieveServices: jest.fn(() => Promise.resolve({})),
  startNotification: jest.fn(() => Promise.resolve()),
  read: jest.fn(() => Promise.resolve([])),
  write: jest.fn(() => Promise.resolve()),
  writeWithoutResponse: jest.fn(() => Promise.resolve()),
  onDiscoverPeripheral: jest.fn(() => ({ remove: jest.fn() })),
  onStopScan: jest.fn(() => ({ remove: jest.fn() })),
  onConnectPeripheral: jest.fn(() => ({ remove: jest.fn() })),
  onDisconnectPeripheral: jest.fn(() => ({ remove: jest.fn() })),
  onDidUpdateValueForCharacteristic: jest.fn(() => ({ remove: jest.fn() })),
  onDidUpdateState: jest.fn(() => ({ remove: jest.fn() })),
}
