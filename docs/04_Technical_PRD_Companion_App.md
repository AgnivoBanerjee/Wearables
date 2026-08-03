# Technical PRD — Companion App (`companion-app-native/`)

**Status:** Built, hardware-verified live (2026-07-31). `companion-app-native` runs on a physical iPhone, connected over real Bluetooth to a real ESP32-C6 running `firmware-esp32/`, streaming live heart rate and step count with Activity-mode control (`ActivityControls.tsx` — Workout/Rest/Sleep, a real Control Point round trip). This is now the only companion app in the project — an earlier web app (`companion-app/`, React + Vite, mock-transport-only) served M1–M3 while the real hardware was still being built and was removed once this native app superseded it entirely; see `docs/00_Journey_Log.md` for that history.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md), [12_Technical_PRD_SDK.md](./12_Technical_PRD_SDK.md)

## 1. Purpose

The user-facing surface: shows live data streamed over real Bluetooth from `firmware-esp32/`, plus historical data from the backend once it's synced. A real mobile app, not a stand-in — real BLE (pairing, connection parameters, background behavior) needs a real native runtime; Web Bluetooth structurally can't expose any of that to a web page (no pairing/bonding control, dies on tab backgrounding, Chromium-only with no Safari/iOS support at all), which is why this project moved off the web app once real hardware became the actual deliverable.

## 2. Approach (as built)

- **Stack:** React Native (bare CLI, not Expo — Expo Go can't load native BLE modules), the SDK (`sdk/`, see `12_Technical_PRD_SDK.md`) for all device communication over `BleTransportNative.js`, `react-native-svg` for the sparkline/icons (RN has no native SVG rendering), `Animated` for the pulse ring and onboarding radar-scan.
- **`companion-core/`** — `domain/liveViewState.js`, `domain/readingBatcher.js`, `application/useLiveView.js`/`ports.js` — is a shared sibling package this app consumes as a dependency (`@wearables-poc/companion-core`), the same relationship it has with `sdk/` for BLE logic.
- **`delivery/`** ports the same visual language established for this product (full-bleed device-photo hero, radar-scan search, a BPM-synced pulse ring, an HR sparkline, per-metric accent colors) using RN primitives — `StyleSheet` instead of CSS, `Animated` instead of CSS keyframes. `App.tsx` is the composition root: `useLiveView` from `companion-core`, a `createBackendClient` adapter, `nativeDeviceConnection.js` wrapping `WearableClient` + `createBleTransportNative()`, and a `requestBlePermissions.js` helper for Android 12+'s runtime `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT` grants (a real requirement — without it, scanning silently finds nothing on real hardware, no error to explain why).
- **Known, disclosed gap:** the design's custom typefaces (Bricolage Grotesque, IBM Plex Sans/Mono) aren't ported — that needs native font-asset linking, unverified so far. Falls back to the system font for now.

**Library swap, 2026-07-31 — `react-native-ble-plx` → `react-native-ble-manager`.** The original adapter (built against `react-native-ble-plx`) connected in isolation, but on the real iPhone its event-based notifications (state changes, scan results, and by extension every characteristic notification) never arrived — confirmed, not assumed: `react-native-ble-plx` has no `codegenConfig`, relying entirely on a legacy event-emitter pattern structurally incompatible with this app's React Native Bridgeless architecture. Promise-based calls worked fine throughout; only events were silently dropped. Swapped to `react-native-ble-manager` (a genuine TurboModule spec) and confirmed events delivered live and continuously on the same device. Full writeup: `12_Technical_PRD_SDK.md` §9.

**A real bug, found live and fixed the same day:** `useLiveView.js`'s backend calls (`getLatestReadings`, `postReadings`) had no error handling — a transient Wi-Fi drop between a physical phone and the dev machine became an unhandled promise rejection, surfacing as a full-screen RedBox in dev mode. Fixed in `companion-core` (shared) with `.catch()` handlers that log a warning and let the live BLE stream continue uninterrupted — background sync failing once is not a reason to interrupt the primary data source.

**A real cross-package React-duplication bug, found and fixed while building this:** `companion-core` is a symlinked sibling package (a `file:` dependency, not an npm workspace member) whose `useLiveView.js` calls real React hooks. npm 7+ auto-installs declared `peerDependencies` — so `react` was getting its own separate copy inside `companion-core/node_modules`, invisible until this app's own composition root actually rendered `useLiveView` for the first time and Jest raised "Invalid hook call: two copies of React." Fixed at the root — `peerDependenciesMeta.react.optional = true` in `companion-core/package.json` (stops the auto-install) plus an explicit single-instance alias (`jest.config.js`'s `moduleNameMapper`; Metro's `resolver.extraNodeModules` for the real bundle).

**Control Point wired into the UI, 2026-07-31 (same protobuf migration as the SDK/firmware):** `ActivityControls.tsx` — Workout/Rest/Sleep buttons on the Live screen — calls `sendControl('setActivityMode', { mode })`, a real Control Point write/notify round trip against the physical ESP32-C6, protobuf-encoded end to end. See `docs/15_BLE_SDK_Deep_Dive.html` §13.

## 3. Screens (see [06_Wireframes.md](./06_Wireframes.md) for layout)

1. **Onboarding/Pairing:** a full-bleed device-photo hero, a real BLE scan-and-connect over `BleTransportNative.js` (not simulated) once Connect is tapped.
2. **Live/Home:** current heart rate (large, updating, BPM-synced pulse ring), today's step count, device connection status, battery indicator, and Activity-mode controls (Workout/Rest/Sleep).
3. **Trends/History** *(not built — M4, Flex)*: chart of heart rate and steps over time, toggle daily/weekly.
4. **Alerts** *(not built — M5, Flex)*: list of threshold-alert events, sourced from the backend analytics layer.

## 4. Functional requirements

- Live view updates without manual refresh, driven by real BLE notifications.
- Trends view (when built) fetches aggregate data from the backend API, not raw readings (keeps the app dumb, logic server-side).
- Handles disconnect/reconnect gracefully (shows "reconnecting" state) — real BLE reconnection, including buffered-reading flush on the firmware side.
- Local cache of last-known values so the UI isn't empty on load before the first fetch resolves.

## 5. Non-functional requirements

- Runs on iOS and Android via `react-native run-ios`/`run-android` against a physical device — the iOS Simulator and Android Emulator have no real Bluetooth radio, a permanent platform restriction, not a config gap.
- Requests Bluetooth + local-network permissions on first run (Android 12+ runtime grants, iOS Bluetooth usage prompt).

## 6. Out of scope (v1)

Native BLE pairing/bonding UI, push notifications, offline-first sync conflict resolution, multi-device support in the UI, custom font linking (see §2's disclosed gap).
