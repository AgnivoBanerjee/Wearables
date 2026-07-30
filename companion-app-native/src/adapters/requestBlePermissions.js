import { PermissionsAndroid, Platform } from 'react-native'

/**
 * A real, necessary piece for production BLE on Android, not a
 * speculative addition: Android 12+ (API 31+) requires runtime requests
 * for BLUETOOTH_SCAN/BLUETOOTH_CONNECT even though they're declared in
 * AndroidManifest.xml — a declared-but-not-requested dangerous permission
 * silently makes manager.startDeviceScan() find nothing, with no error to
 * explain why. Older Android needs ACCESS_FINE_LOCATION instead (the OS's
 * own historical conflation of "can scan for BLE" with "can infer
 * location" — see AndroidManifest.xml's comment for why this app's
 * neverForLocation claim only applies to API 31+).
 *
 * iOS needs no equivalent runtime call: the system shows its own
 * permission dialog automatically on first real Bluetooth-central use,
 * driven by Info.plist's NSBluetoothAlwaysUsageDescription — there's no
 * separate API to request it ahead of time the way Android's is.
 */
export async function requestBlePermissions() {
  if (Platform.OS !== 'android') return true

  if (Platform.Version >= 31) {
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ])
    return Object.values(granted).every((result) => result === PermissionsAndroid.RESULTS.GRANTED)
  }

  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)
  return granted === PermissionsAndroid.RESULTS.GRANTED
}
