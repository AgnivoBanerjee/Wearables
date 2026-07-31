import { useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { RestIcon, SleepIcon, WorkoutIcon } from './icons'
import { useTheme } from './theme'

type Mode = 'workout' | 'rest' | 'sleep'

const MODES: { mode: Mode; label: string; Icon: typeof WorkoutIcon }[] = [
  { mode: 'workout', label: 'Workout', Icon: WorkoutIcon },
  { mode: 'rest', label: 'Rest', Icon: RestIcon },
  { mode: 'sleep', label: 'Sleep', Icon: SleepIcon },
]

/**
 * Puts the demo's Activity-mode control directly on the phone's own
 * LiveScreen, sending a real Control Point write (`setActivityMode`)
 * through the connection useLiveView already has open — no separate
 * operator console/connection needed. (An earlier design explored a
 * laptop-side HTML console instead; dropped once it turned out to
 * require either a second simultaneous BLE connection — not a real
 * product behavior for a single-user wearable — or routing through the
 * backend, more machinery than this warranted once the simpler option
 * was on the table.)
 *
 * accentByMode intentionally reuses this app's existing per-metric-
 * accent-color convention (theme.ts) rather than inventing a new palette
 * just for this: workout borrows the heart-rate accent (energetic),
 * sleep borrows the onboarding ice-blue (night), rest borrows the
 * healthy-battery green (calm) — each mode reads as "the same kind of
 * thing" as an existing part of the UI, not a bolted-on feature.
 */
export function ActivityControls({
  sendControl,
  disabled,
}: {
  sendControl: (name: string, params?: object) => Promise<void>
  disabled: boolean
}) {
  const theme = useTheme()
  const [activeMode, setActiveMode] = useState<Mode | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const scales = useRef<Record<Mode, Animated.Value>>({
    workout: new Animated.Value(1),
    rest: new Animated.Value(1),
    sleep: new Animated.Value(1),
  }).current

  const accentByMode: Record<Mode, string> = {
    workout: theme.accentHr,
    rest: theme.accentBatteryOk,
    sleep: theme.onboardingIce,
  }

  function press(mode: Mode) {
    Animated.sequence([
      Animated.spring(scales[mode], { toValue: 0.88, useNativeDriver: true, speed: 40, bounciness: 0 }),
      Animated.spring(scales[mode], { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 10 }),
    ]).start()

    sendControl('setActivityMode', { mode })
      .then(() => {
        setActiveMode(mode)
        setStatus(`${mode} ✓`)
      })
      .catch((err) => setStatus(`${mode} failed: ${err?.message ?? err}`))
  }

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: theme.textDim }]}>Activity mode</Text>
      <View style={styles.row}>
        {MODES.map(({ mode, label, Icon }) => {
          const isActive = activeMode === mode
          const accent = accentByMode[mode]
          return (
            <Animated.View key={mode} style={{ transform: [{ scale: scales[mode] }], flex: 1 }}>
              <Pressable
                disabled={disabled}
                onPress={() => press(mode)}
                style={[
                  styles.button,
                  {
                    backgroundColor: isActive ? accent : theme.surface,
                    borderColor: isActive ? accent : theme.border,
                    opacity: disabled ? 0.4 : 1,
                  },
                ]}
              >
                <Icon size={18} color={isActive ? theme.onboardingInk : theme.textDim} />
                <Text style={[styles.buttonLabel, { color: isActive ? theme.onboardingInk : theme.text }]}>{label}</Text>
              </Pressable>
            </Animated.View>
          )
        })}
      </View>
      {status ? <Text style={[styles.status, { color: theme.textDim }]}>{status}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  title: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  row: { flexDirection: 'row', gap: 10 },
  button: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 6,
  },
  buttonLabel: { fontSize: 12, fontWeight: '700' },
  status: { fontSize: 12, fontWeight: '500' },
})
