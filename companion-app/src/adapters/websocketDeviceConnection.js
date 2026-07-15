/**
 * Adapter implementing the DeviceConnection port: connects to the firmware
 * simulator's WebSocket, parses the GATT-shaped JSON messages it emits
 * (see firmware-simulator/adapters/websocket_sink.py), and translates them
 * into onReading/onStatusChange callbacks. Auto-reconnects with backoff on
 * drop — mirrors real BLE reconnection UX (docs/04 §4).
 */
const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000]

export function connect(url, { onReading, onStatusChange }) {
  let socket = null
  let attempt = 0
  let closedByCaller = false
  let retryTimer = null

  function open() {
    onStatusChange(attempt === 0 ? 'connecting' : 'reconnecting')
    socket = new WebSocket(url)

    socket.onopen = () => {
      attempt = 0
      onStatusChange('connected')
    }

    socket.onmessage = (event) => {
      onReading(JSON.parse(event.data))
    }

    socket.onclose = () => {
      if (closedByCaller) return
      onStatusChange('disconnected')
      const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)]
      attempt += 1
      retryTimer = setTimeout(open, delay)
    }

    socket.onerror = () => {
      socket.close()
    }
  }

  open()

  return function disconnect() {
    closedByCaller = true
    clearTimeout(retryTimer)
    socket?.close()
  }
}
