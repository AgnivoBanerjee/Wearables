import { useEffect, useMemo, useRef } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { ActivityControls } from './ActivityControls'
import { BatteryIndicator } from './BatteryIndicator'
import { ConnectionStatusBadge } from './ConnectionStatusBadge'
import { FootstepsIcon, HeartIcon } from './icons'
import { Sparkline } from './Sparkline'
import { useTheme } from './theme'
import { useRecentValues } from './useRecentValues'

type ViewState = {
  currentHr: number | null
  todaySteps: number
  batteryPercent: number | null
  connectionStatus: string
  sendControl: (name: string, params?: object) => Promise<void>
}

/**
 * Ports companion-app/src/delivery/LiveScreen.jsx: reads only from
 * viewState (companion-core's useLiveView), never touches BLE directly —
 * same "dumb" delivery-layer contract as the web version. The pulse-ring
 * beat-duration math (1.6x stretch, single ring, floor 0.5s) is copied
 * verbatim, including the reasoning in the original's comment — it's
 * about how an expanding-ring animation is *perceived*, not literal bpm
 * accuracy, and that reasoning doesn't change with the rendering target.
 */
export function LiveScreen({ viewState, deviceName }: { viewState: ViewState; deviceName: string }) {
  const theme = useTheme()
  const { currentHr, todaySteps, batteryPercent, connectionStatus, sendControl } = viewState
  const hrHistory = useRecentValues(currentHr)
  const beatSeconds = currentHr ? Math.max(0.5, (60 / currentHr) * 1.6) : 1.4

  const ringAnim = useRef(new Animated.Value(0)).current
  useEffect(() => {
    ringAnim.setValue(0)
    const loop = Animated.loop(
      Animated.timing(ringAnim, {
        toValue: 1,
        duration: beatSeconds * 1000,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [beatSeconds, ringAnim])

  const ringStyle = useMemo(
    () => ({
      opacity: ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
      transform: [{ scale: ringAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
    }),
    [ringAnim],
  )

  return (
    <View style={[styles.screen, { backgroundColor: theme.pageBg }]}>
      <View style={styles.topRow}>
        <ConnectionStatusBadge status={connectionStatus} />
        <View style={styles.topRowRight}>
          {deviceName ? <Text style={[styles.deviceLabel, { color: theme.textDim }]}>{deviceName}</Text> : null}
          <BatteryIndicator percent={batteryPercent} />
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.eyebrowRow}>
          <HeartIcon size={12} color={theme.accentHr} />
          <Text style={[styles.eyebrow, { color: theme.accentHr }]}>Heart rate</Text>
        </View>

        <View style={styles.pulseWrap}>
          <Animated.View style={[styles.pulseRing, { borderColor: theme.accentHr }, ringStyle]} />
          <View style={styles.hrValueRow}>
            <Text style={[styles.hrValue, { color: theme.textH }]}>{currentHr ?? '--'}</Text>
            <Text style={[styles.hrUnit, { color: theme.textDim }]}>bpm</Text>
          </View>
        </View>

        <Text style={[styles.hrCaption, { color: theme.textDim }]}>
          {connectionStatus === 'connected' ? 'Live, updating' : 'Waiting for data…'}
        </Text>

        <View style={styles.sparklineWrap}>
          <Sparkline values={hrHistory} stroke={theme.accentHr} />
        </View>
      </View>

      <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.statIconChip, { backgroundColor: theme.accentSteps + '26' }]}>
          <FootstepsIcon size={18} color={theme.accentSteps} />
        </View>
        <Text style={[styles.statValue, { color: theme.textH }]}>{todaySteps.toLocaleString()}</Text>
        <Text style={[styles.statLabel, { color: theme.textDim }]}>steps today</Text>
      </View>

      <ActivityControls sendControl={sendControl} disabled={connectionStatus !== 'connected'} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, paddingTop: 60, gap: 28 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topRowRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deviceLabel: { fontSize: 12, fontWeight: '600' },
  hero: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  pulseWrap: { width: 180, height: 180, alignItems: 'center', justifyContent: 'center' },
  pulseRing: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 2 },
  hrValueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  hrValue: { fontSize: 64, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hrUnit: { fontSize: 16, fontWeight: '600', marginBottom: 10 },
  hrCaption: { fontSize: 13, fontWeight: '500' },
  sparklineWrap: { marginTop: 8 },
  statCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'flex-start',
    gap: 4,
  },
  statIconChip: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statValue: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 13, fontWeight: '500' },
})
