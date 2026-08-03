import { StyleSheet, Text, View } from 'react-native'
import { BatteryIcon } from './icons'
import { useTheme } from './theme'

// Deliberately a small top-bar chip, not a stat-card — the same
// reasoning an earlier web app's BatteryIndicator.jsx used: battery is a
// device status, not a health metric a user watches the way they watch
// HR/steps.
export function BatteryIndicator({ percent }: { percent: number | null }) {
  const theme = useTheme()
  if (percent == null) return null

  const low = percent <= 20

  return (
    <View style={styles.chip}>
      <BatteryIcon size={13} color={low ? theme.accentBatteryLow : theme.accentBatteryOk} />
      <Text style={[styles.label, { color: theme.textH }]}>{percent}%</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 12, fontWeight: '600' },
})
