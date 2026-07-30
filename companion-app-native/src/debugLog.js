/**
 * Temporary on-screen debug log — added specifically because neither
 * Metro's remote console (its logging websocket appears to need a network
 * path this phone can't reach, separate from the bundle-serving path that
 * does work) nor the device's native syslog surfaced any JS console
 * output during live BLE debugging on a real device. Rendering the
 * actual state/error text directly in the app is the one channel
 * guaranteed to work regardless of what's wrong with the logging
 * pipeline. Not wired into any port — purely a visible pub-sub the
 * DebugOverlay component subscribes to.
 */
let entries = []
const listeners = new Set()

export function pushDebugLog(message) {
  const line = `${new Date().toISOString().slice(11, 19)} ${message}`
  entries = [...entries, line].slice(-8)
  listeners.forEach((listener) => listener(entries))
}

export function subscribeDebugLog(listener) {
  listeners.add(listener)
  listener(entries)
  return () => listeners.delete(listener)
}
