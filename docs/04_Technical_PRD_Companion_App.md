# Technical PRD — Companion App

**Status:** Draft v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

The user-facing surface: shows live data from the device (simulator), then historical trends and alerts once the backend exists. Ships as a web app for v1 — deliberately not native — since the BLE layer is simulated anyway, so a native app buys realism only in appearance, not in substance, at significantly more build cost.

## 2. v1 approach (lean)

- **Stack:** React (Vite), a charting library (Recharts), plain `fetch`/WebSocket client. No mobile framework, no app-store packaging.
- **Milestone 1:** connects directly to the firmware simulator's WebSocket, no backend involved — proves the device→app contract works.
- **Milestone 2+:** switches to reading from/writing to the backend API instead of the device directly (the backend becomes the intermediary, as it would with a real phone app relaying BLE data to the cloud).

## 3. Screens (see [06_Wireframes.md](./06_Wireframes.md) for layout)

1. **Onboarding/Pairing (stub):** simulate "discovering" and "pairing" with the device — a deliberately thin screen, since real BLE pairing isn't in scope, but it establishes where that UX would live.
2. **Live/Home:** current heart rate (large, updating), today's step count, device connection status, battery indicator.
3. **Trends/History:** chart of heart rate and steps over the simulated days (line/bar chart), toggle daily/weekly.
4. **Alerts:** list of threshold-alert events (e.g., "HR spiked above 140 bpm at 14:32"), sourced from the backend analytics layer.

## 4. Functional requirements

- Live view updates without manual refresh (WebSocket push or short-poll).
- Trends view fetches aggregate data from backend API, not raw readings (keeps the app dumb, logic server-side).
- Handles disconnect/reconnect gracefully (shows "reconnecting" state) — mirrors real BLE reconnection UX.
- Local cache of last-known values so the UI isn't empty on load before the first fetch resolves.

## 5. Non-functional requirements

- Runs in any modern browser, no build/install step for the demo beyond `npm run dev`.
- Responsive enough to look reasonable at a phone-sized viewport (since it's standing in for a mobile app) without needing to actually be a mobile app.

## 6. Upgrade path (only if time permits)

Wrap the same screens in React Native or Flutter; replace the WebSocket-to-simulator connection with a real BLE central library; add push notifications for alerts instead of in-app banners.

## 7. Out of scope (v1)

Native BLE pairing flow, push notifications, offline-first sync conflict resolution, multi-device support in the UI.
