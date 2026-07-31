/**
 * Ports — contracts the application layer needs from the outside world.
 * JS has no interfaces, so these are documentation the adapters are
 * written against (structurally the same idea as the Protocol classes in
 * backend/application/ports.py and firmware-simulator/application/ports.py)
 * rather than an enforced type. useLiveView.js never imports a concrete
 * adapter — only these shapes, injected by the composition root
 * (delivery/App.jsx).
 */

/**
 * Opens a connection to a device (by device identity, not a transport
 * URL — a real DeviceConnection connects by *what*, not *where*; the URL
 * a WebSocket-based adapter happens to need is that adapter's own config,
 * injected at construction, not part of this call) and starts delivering
 * readings/status via callbacks.
 *
 * Returns `{disconnect, sendControl}` rather than a bare disconnect
 * function — added so a delivery layer can send a real Control Point
 * command (e.g. activity-mode buttons on companion-app-native's
 * LiveScreen) through the same connection already open, instead of
 * needing a second independent connection just to send one command. Every
 * concrete adapter must implement both, even if a given delivery layer
 * doesn't call sendControl yet (companion-app's web LiveScreen doesn't,
 * at time of writing) — the port is one honest, complete contract.
 * @typedef {(deviceId: string, callbacks: {onReading: (reading: object) => void, onStatusChange: (status: string) => void}) => {
 *   disconnect: () => void,
 *   sendControl: (name: string, params?: object) => Promise<void>,
 * }} DeviceConnection
 */

/**
 * @typedef {Object} BackendClient
 * @property {(deviceId: string, readings: object[]) => Promise<void>} postReadings
 * @property {(deviceId: string) => Promise<Record<string, {value: number, ts: string}|null>>} getLatestReadings
 */

export {}
