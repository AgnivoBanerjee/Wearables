import { Image, StyleSheet, Text, View } from 'react-native'

const appIcon = require('../assets/app-icon.png')

/**
 * A JS-controlled splash, shown for a fixed minimum duration by App.tsx
 * before the real Onboarding/LiveScreen content mounts. Exists to smooth
 * over a real, observed launch-sequence problem: iOS's own
 * LaunchScreen.storyboard is dismissed the instant RN's root view mounts,
 * which (before this fix) landed on a blank black frame for a beat while
 * the first real JS render committed -- registering as a jarring flash on
 * a real device, not a design nitpick.
 *
 * Deliberately matches LaunchScreen.storyboard's white background and
 * centered icon exactly, so the native-splash -> JS-splash handoff is
 * invisible (same image, same position, same background) -- only the
 * JS-splash -> real-content transition is ever visible to the user, and
 * that one is a deliberate, controlled-duration reveal instead of an
 * accidental one.
 */
export function SplashScreen() {
  return (
    <View style={styles.container}>
      <Image source={appIcon} style={styles.icon} resizeMode="contain" />
      <Text style={styles.wordmark}>HuginFit</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  icon: { width: 132, height: 132 },
  wordmark: { fontSize: 22, fontWeight: '700', color: '#05070a', letterSpacing: 0.5 },
})
