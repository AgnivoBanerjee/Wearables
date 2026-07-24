# Technical PRD — Companion App

**Status:** Draft v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

The user-facing surface: shows live data from the device (simulator), then historical trends and alerts once the backend exists. Ships as a web app — a confirmed, discussed stand-in for a native mobile app (see `02_PRD_Master.md` §5), since the BLE radio is mocked regardless of app platform, and the evaluation weight is on the BLE protocol and SDK, not the app's shell technology.

## 2. v1 approach (lean)

- **Stack:** React (Vite), the SDK (`sdk/`, see `12_Technical_PRD_SDK.md`) for all device communication. No charting library — the Live screen's HR sparkline is a plain hand-rolled SVG polyline (`delivery/Sparkline.jsx`), matching this project's lean-dependency preference; no mobile framework, no app-store packaging.
- **Milestone 1:** connected directly to the firmware simulator's WebSocket, no backend, no SDK yet — proved the device→app contract works.
- **Milestone 2:** added the backend as a second path (batched ingest + latest-on-load) alongside the M1 device connection.
- **Milestone 3 (done):** the app's direct WebSocket adapter was retired in favor of the SDK — the app calls `WearableClient.connect()`/`.on(...)` instead of managing a `WebSocket` itself. This is the point where "BLE abstraction" became concretely true: the app no longer knows the transport is a WebSocket at all, let alone that it used to speak raw JSON.
- **Post-M3 (2026-07-24):** a full visual redesign ("Pulse" — dark-first, per-metric accent colors, a live BPM-synced pulse ring, the HR sparkline above) landed, confined entirely to `index.css` and `delivery/` — no port or use-case changes. See the journey log entry of the same date for the full rationale.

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

Wrap the same screens in React Native or Flutter, still consuming the same SDK; add push notifications for alerts instead of in-app banners. Swapping the SDK's internal transport for real BLE (see `12_Technical_PRD_SDK.md` §6) requires no change here at all — that's the point of the SDK boundary.

## 7. Out of scope (v1)

Native BLE pairing flow, push notifications, offline-first sync conflict resolution, multi-device support in the UI.
