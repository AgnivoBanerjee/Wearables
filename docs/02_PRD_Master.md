# Master PRD — Smart Wearables Platform (POC)

**Status:** v2 — reconciled against the real assignment brief, received 2026-07-16
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [12_Technical_PRD_SDK.md](./12_Technical_PRD_SDK.md)

## 1. One-liner

An end-to-end smart wearables platform — simulated device → companion app → cloud backend → analytics — demonstrating fitness tracking (heart rate, steps, sleep) as a working POC, built incrementally so every milestone is independently demoable.

## 2. Why this exists

Interview assignment intended to demonstrate: (a) understanding of a real wearables platform's architecture end to end, (b) ability to scope and sequence work into demoable milestones, (c) hands-on firmware background applied to a device-simulation layer, and (d) full-stack execution (app, backend, analytics) using Claude Code for implementation.

## 3. Target user (demo persona)

A fitness-conscious individual who wants to see their heart rate and activity in near-real-time and review trends over days/weeks. One persona, one device, is sufficient for the POC — multi-user is a later milestone, not a core goal.

## 4. Goals

- Show a complete, working data path: simulated sensor → **a real, specified BLE protocol** → **a reusable SDK** → app → cloud → analytics → back to app.
- Make every layer's design decisions explicit and defensible (why REST vs MQTT, why web app vs native, why this GATT profile, etc.) — see [01_Architecture_Overview.md](./01_Architecture_Overview.md) §6.
- Ship in milestones; each milestone must produce something that can be demoed live, not just described.
- Be explicit, at every point, about what's simulated vs. real, so the demo doesn't overclaim — genuinely design the BLE protocol and the SDK's API even though the radio and the app's platform are both stand-ins.

## 5. Non-goals (for this POC)

**Superseded 2026-07-31 — the two biggest items below no longer hold.** The original v1 scope (this section, as first written) deliberately mocked the radio and stood in a web app for a native one. A later interviewer-driven pivot (branch `ble-hardware-port`) built and hardware-verified both: a real ESP32-C6 + NimBLE GATT server (`firmware-esp32/`) and a React Native companion app (`companion-app-native/`) connected over genuine Bluetooth, live-streaming real sensor data end to end. See `docs/12_Technical_PRD_SDK.md` §9 and `docs/03_Technical_PRD_Firmware_Simulator.md` §9. The web app (`companion-app/`) still uses the mocked transport by default — kept as the fast-iteration path, not replaced.

- ~~Real BLE radio hardware~~ — superseded above; see `firmware-esp32/`.
- Production-grade scale, multi-tenant security, or regulatory (HIPAA/FDA) compliance.
- ~~A native mobile app~~ — superseded above; see `companion-app-native/`.
- ML-based insights (v1 analytics is rule-based).
- Publishing the SDK to npm or an app store — it's a real package, locally consumed.

## 6. Scope: functional requirements by layer

### Device / Firmware (simulated)
- Continuously generates realistic heart-rate and step-count data (see [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md)).
- Models device state (idle, advertising, connected, streaming, low-battery) the way real firmware would.
- Exposes data over a real GATT profile — services/characteristics, binary encoding, MTU-aware framing (§4 of the firmware PRD) — over a mocked radio, so the transport can be swapped for real BLE later without touching anything above it.

### SDK (M3)
- Abstracts the GATT profile above behind a small, documented, transport-agnostic public API.
- Usable standalone, with no app UI — the M3 demo criterion is exactly this.
- See [12_Technical_PRD_SDK.md](./12_Technical_PRD_SDK.md).

### Companion App (web, v1)
- Connect to the (simulated) device **via the SDK**, not directly, and show live heart rate + step count.
- Show historical trend (daily/weekly) once cloud sync exists (Milestone 2+).
- Surface a threshold alert (e.g., HR too high) when the analytics layer flags one.
- See [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md).

### Backend / Cloud
- Ingest readings from the app, persist them, and serve them back via API.
- Compute daily aggregates and threshold alerts.
- See [05_Technical_PRD_Backend_Cloud.md](./05_Technical_PRD_Backend_Cloud.md).

## 7. Success criteria (POC-level)

- A live demo can show: the SDK connecting and streaming events with no app UI involved → device data appearing in the app in real time via the SDK → the same data persisted and visible after a refresh/new session → a trend chart over multiple simulated days → an alert firing correctly.
- Anyone reviewing the repo can see, in the architecture doc and technical PRDs, exactly what's simulated vs. real and why, without needing it explained verbally — including the GATT profile and the SDK's API, both genuinely designed rather than sketched.
- Each milestone (see [07_Milestone_Plan.md](./07_Milestone_Plan.md)) is demoable on its own — no "everything only works if you skip to the last milestone."
- Final deliverables package includes a short demo video and a design doc covering memory/power considerations (see [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md) §8) — both explicit requirements in the real brief, assembled once the milestones being demoed are locked in.

## 8. Assumptions & constraints

Full list in [01_Architecture_Overview.md](./01_Architecture_Overview.md) §5. Headline ones:
- No physical hardware; firmware behavior is simulated but structured like real firmware, and the BLE radio link is mocked while the protocol design itself is real.
- The real assignment brief arrived 2026-07-16 ("Build a Connected Wearable Platform") and this PRD is reconciled against it; see [01_Architecture_Overview.md](./01_Architecture_Overview.md) §7 for the specific decisions that changed as a result.
- Lean-first build order (§6 of architecture doc): simplest viable component at every layer first, realism upgrades only if time permits.

## 9. Risks

- **Scope creep across layers** — mitigated by strict milestone gating (nothing in M2 starts before M1 demos cleanly).
- **BLE protocol / SDK retrofit takes longer than estimated** — mitigated by the clean-architecture port/adapter split already in place for M1/M2, which bounds this to a new adapter + a new package rather than a rewrite.
- **Over-engineering the simulator** — mitigated by defaulting to the standalone-service approach and treating the embedded-emulator route as strictly optional.

## 10. Out of scope / future work

SpO2, sleep staging, ML-based insights, multi-tenant auth, HIPAA-grade compliance, admin/fleet dashboard beyond a minimal stub, publishing the SDK externally.

~~Native mobile app with real BLE, real embedded firmware on physical MCU~~ — superseded 2026-07-31, see §5's note above; both are now built and hardware-verified live (`firmware-esp32/`, `companion-app-native/`).
