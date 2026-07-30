import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'

const LABELS: Record<string, string> = {
  idle: 'Idle',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  disconnected: 'Disconnected',
}

export function ConnectionStatusBadge({ status }: { status: string }) {
  const theme = useTheme()
  const dotColor = status === 'connected' ? theme.accentLive : status === 'reconnecting' ? theme.accentBatteryLow : theme.textDim

  return (
    <View style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.label, { color: theme.textH }]}>{LABELS[status] ?? status}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontSize: 12, fontWeight: '600' },
})
