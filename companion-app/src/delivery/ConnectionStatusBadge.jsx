const LABELS = {
  idle: 'Idle',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  disconnected: 'Disconnected',
}

export function ConnectionStatusBadge({ status }) {
  return (
    <span className={`status-badge status-${status}`}>
      <span className="dot" aria-hidden="true">
        {status === 'connected' ? '●' : '○'}
      </span>
      {LABELS[status] ?? status}
    </span>
  )
}
