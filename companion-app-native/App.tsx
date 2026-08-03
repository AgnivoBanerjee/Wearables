/**
 * Composition root — the only place that reads config and builds every
 * concrete adapter, using @wearables-poc/companion-core's useLiveView for
 * the actual state (the same job an earlier, now-removed web app's
 * App.jsx did). Nothing below this file knows where config comes from or
 * which adapter it's talking to.
 *
 * Config is a plain object, not react-native-config or an .env file: RN
 * has no Vite-style import.meta.env, and adding a native-linked config
 * library just to read a few constants would be exactly the kind of
 * dependency this project's lean-first principle (docs/01 §6) pushes
 * back on. Real per-environment overrides (a teammate's own backend URL,
 * say) would be the honest reason to add one later — not yet needed here.
 *
 * @format
 */
import { useEffect, useState } from 'react'
import { useLiveView } from '@wearables-poc/companion-core'
import { StatusBar, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { createBackendClient } from './src/adapters/backendClient'
import { createNativeDeviceConnection } from './src/adapters/nativeDeviceConnection'
import { DebugOverlay } from './src/delivery/DebugOverlay'
import { LiveScreen } from './src/delivery/LiveScreen'
import { Onboarding } from './src/delivery/Onboarding'
import { SplashScreen } from './src/delivery/SplashScreen'
import { useTheme } from './src/delivery/theme'

// Long enough to read as a deliberate brand moment, not a glitch -- short
// enough not to feel like a stall. See SplashScreen.tsx's own comment for
// why this exists at all (papering over a real black-flash gap between
// iOS's native LaunchScreen and RN's first JS-driven frame).
const SPLASH_DURATION_MS = 1400

// Matches the sim-device-001 / "Agnivo's Smart Watch" convention used
// throughout this project (firmware-esp32/main.c's DEVICE_NAME, companion-
// app's .env.example) — deviceId is what BleTransportNative.js actually
// scans for by advertised name; deviceName is cosmetic only.
const config = {
  deviceId: 'sim-device-001',
  deviceName: "Agnivo's Smart Watch",
  // The iOS Simulator and (with the 10.0.2.2 alias) the Android Emulator
  // both have a path back to the dev machine's loopback interface — but a
  // *physical* phone is a genuinely separate device on the same Wi-Fi
  // network, where `localhost` means the phone itself. A real bug caught
  // live: this first ran on a physical iPhone via `react-native run-ios
  // --device`, and `localhost` silently went nowhere (no crash — fetch
  // just never resolves the way it does on Simulator/emulator, so
  // useLiveView's hydration quietly never completes).
  //
  // Originally a hardcoded LAN IP here (192.168.0.143) — worked, but broke
  // silently every time the Mac joined a different Wi-Fi network, needing
  // a manual re-lookup (`ipconfig getifaddr en0`) and a code edit before
  // every demo. Switched to the Mac's own Bonjour/mDNS hostname instead
  // (`scutil --get LocalHostName` on this machine): a `.local` hostname
  // resolves automatically on whatever local network the phone and Mac
  // currently share, no IP lookup or rebuild ever needed again. iOS
  // resolves `.local` natively (Bonjour, no extra library) — reliable for
  // this app's current iPhone-only real-hardware demo. Two real caveats,
  // not hypothetical: (1) needs multicast/mDNS traffic allowed on the
  // network — normal on home/office Wi-Fi, can be blocked on locked-down
  // guest/corporate networks, in which case falling back to a raw LAN IP
  // is the fix; (2) Android does NOT reliably resolve `.local` hostnames
  // this way (no NsdManager-based discovery here) — an Android physical-
  // device demo would need the real IP again, or a proper service-
  // discovery library (react-native-zeroconf) instead of this shortcut.
  backendUrl: 'http://Keus-Lap-1093.local:8000',
  backendAuthToken: 'dev-demo-token',
}

const backendClient = createBackendClient({
  baseUrl: config.backendUrl,
  authToken: config.backendAuthToken,
})

const deviceConnection = createNativeDeviceConnection()

function App() {
  const theme = useTheme()
  const [paired, setPaired] = useState(false)
  const [showSplash, setShowSplash] = useState(true)
  const viewState = useLiveView(paired, {
    deviceId: config.deviceId,
    deviceConnection,
    backendClient,
  })

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS)
    return () => clearTimeout(timer)
  }, [])

  if (showSplash) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" />
        <SplashScreen />
      </SafeAreaProvider>
    )
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <View style={[styles.container, { backgroundColor: theme.pageBg }]}>
        {!paired ? (
          <Onboarding deviceName={config.deviceName} onConnect={() => setPaired(true)} />
        ) : (
          <LiveScreen viewState={viewState} deviceName={config.deviceName} />
        )}
        {/* Re-enabled 2026-08-03 to diagnose a real connect failure
            (root cause: iOS Low Power Mode silently suspends BLE
            scanning — see docs/00_Journey_Log.md's 2026-08-03 entry).
            Left on deliberately rather than reverted: cheap to keep
            around and has already paid for itself once as a live
            diagnostic, especially valuable right before the actual
            interview demo. See debugLog.js/DebugOverlay.tsx. */}
        <DebugOverlay />
      </View>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
})

export default App
