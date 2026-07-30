import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'

const watchPhoto = require('../assets/watch-photo.jpg')

const RING_COUNT = 3
const RING_STAGGER_MS = 500
const RING_DURATION_MS = 1500

/**
 * Ports companion-app/src/delivery/Onboarding.jsx: same 800ms fake-search
 * beat, same prop contract (deviceName is a display-only label from the
 * composition root — never the real deviceId the connection uses, so this
 * stays a pure presentational component), same full-bleed device-photo
 * hero. Only the implementation is RN-native: ImageBackground instead of
 * a CSS custom-property background, Animated loops instead of CSS
 * keyframes for the radar-scan rings.
 */
export function Onboarding({ deviceName, onConnect }: { deviceName: string; onConnect: () => void }) {
  const theme = useTheme()
  const [found, setFound] = useState(false)
  const ringAnims = useRef(Array.from({ length: RING_COUNT }, () => new Animated.Value(0))).current

  useEffect(() => {
    const timer = setTimeout(() => setFound(true), 800)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (found) return undefined

    const loops = ringAnims.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * RING_STAGGER_MS),
          Animated.timing(anim, {
            toValue: 1,
            duration: RING_DURATION_MS,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ),
    )
    loops.forEach((loop) => loop.start())
    return () => loops.forEach((loop) => loop.stop())
  }, [found, ringAnims])

  return (
    <ImageBackground source={watchPhoto} style={styles.background} resizeMode="cover">
      <View style={[styles.scrim, { backgroundColor: 'rgba(5,7,10,0.55)' }]}>
        <View style={styles.copy}>
          <Text style={[styles.status, { color: theme.onboardingIce }]}>Device not paired</Text>
          <Text style={styles.headline}>Connect your device for continuous health monitoring.</Text>
        </View>

        {!found ? (
          <View style={styles.radarSection}>
            <View style={styles.radar}>
              {ringAnims.map((anim, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.radarRing,
                    {
                      borderColor: theme.onboardingIce,
                      opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                      transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
                    },
                  ]}
                />
              ))}
              <View style={[styles.radarCore, { backgroundColor: theme.onboardingIce }]} />
            </View>
            <Text style={styles.searchingLabel}>Searching…</Text>
          </View>
        ) : (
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
        )}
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
  radarSection: { alignItems: 'center', gap: 16 },
  radar: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  radarRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
  },
  radarCore: { width: 12, height: 12, borderRadius: 6 },
  searchingLabel: { fontSize: 14, fontWeight: '600', color: '#f2f4f6' },
  deviceFound: { alignItems: 'center', gap: 8 },
  foundLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  deviceName: { fontSize: 20, fontWeight: '700', color: '#f2f4f6', marginBottom: 8 },
  connectButton: { paddingHorizontal: 32, paddingVertical: 14, borderRadius: 999 },
  connectButtonLabel: { fontSize: 16, fontWeight: '700', color: '#05070a' },
})
