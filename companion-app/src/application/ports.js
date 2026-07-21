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
 * Opens a connection and starts delivering readings/status via callbacks;
 * returns a disconnect function.
 * @typedef {(url: string, callbacks: {onReading: (reading: object) => void, onStatusChange: (status: string) => void}) => (() => void)} DeviceConnection
 */

/**
 * @typedef {Object} BackendClient
 * @property {(deviceId: string, readings: object[]) => Promise<void>} postReadings
 * @property {(deviceId: string) => Promise<Record<string, {value: number, ts: string}|null>>} getLatestReadings
 */

export {}
