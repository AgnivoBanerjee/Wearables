import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'

const watchPhoto = require('../assets/watch-photo.jpg')

/**
 * Ports companion-app/src/delivery/Onboarding.jsx's device-photo hero and
 * prop contract (deviceName is a display-only label from the composition
 * root — never the real deviceId the connection uses, so this stays a
 * pure presentational component).
 *
 * No longer simulates a "searching, then found" beat before showing
 * Connect: that made sense when the underlying transport was always
 * MockTransport (a real device search never actually happened, so a fake
 * one stood in for it), but companion-app-native talks real BLE — a real
 * scan already happens for real once Connect is tapped
 * (BleTransportNative.js). An artificial delay in front of that was just
 * an extra wait with nothing behind it, and read as a launch-time glitch
 * on a real device (see App.tsx's SplashScreen for the related fix).
 */
export function Onboarding({ deviceName, onConnect }: { deviceName: string; onConnect: () => void }) {
  const theme = useTheme()

  return (
    <ImageBackground source={watchPhoto} style={styles.background} resizeMode="cover">
      <View style={[styles.scrim, { backgroundColor: 'rgba(5,7,10,0.55)' }]}>
        <View style={styles.copy}>
          <Text style={[styles.status, { color: theme.onboardingIce }]}>Device not paired</Text>
          <Text style={styles.headline}>Connect your device for continuous health monitoring.</Text>
        </View>

        <View style={styles.deviceFound}>
          <Text style={[styles.foundLabel, { color: theme.onboardingIce }]}>Device found</Text>
          <Text style={styles.deviceName}>{deviceName}</Text>
          <Pressable
            onPress={onConnect}
            style={({ pressed }) => [
              styles.connectButton,
              { backgroundColor: theme.onboardingCopper, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.connectButtonLabel}>Connect</Text>
          </Pressable>
        </View>
      </View>
    </ImageBackground>
  )
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  scrim: { flex: 1, justifyContent: 'space-between', padding: 28, paddingTop: 72, paddingBottom: 56 },
  copy: { gap: 10 },
  status: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  headline: { fontSize: 30, fontWeight: '700', color: '#f2f4f6', lineHeight: 38 },
  deviceFound: { alignItems: 'center', gap: 8 },
  foundLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  deviceName: { fontSize: 20, fontWeight: '700', color: '#f2f4f6', marginBottom: 8 },
  connectButton: { paddingHorizontal: 32, paddingVertical: 14, borderRadius: 999 },
  connectButtonLabel: { fontSize: 16, fontWeight: '700', color: '#05070a' },
})
