# Master PRD — Smart Wearables Platform (POC)

**Status:** Draft v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md)

## 1. One-liner

An end-to-end smart wearables platform — simulated device → companion app → cloud backend → analytics — demonstrating fitness tracking (heart rate, steps, sleep) as a working POC, built incrementally so every milestone is independently demoable.

## 2. Why this exists

Interview assignment intended to demonstrate: (a) understanding of a real wearables platform's architecture end to end, (b) ability to scope and sequence work into demoable milestones, (c) hands-on firmware background applied to a device-simulation layer, and (d) full-stack execution (app, backend, analytics) using Claude Code for implementation.

## 3. Target user (demo persona)

A fitness-conscious individual who wants to see their heart rate and activity in near-real-time and review trends over days/weeks. One persona, one device, is sufficient for the POC — multi-user is a later milestone, not a core goal.

## 4. Goals

- Show a complete, working data path: simulated sensor → firmware-style processing → app → cloud → analytics → back to app.
- Make every layer's design decisions explicit and defensible (why REST vs MQTT, why web app vs native, etc.) — see [01_Architecture_Overview.md](./01_Architecture_Overview.md) §6.
- Ship in milestones; each milestone must produce something that can be demoed live, not just described.
- Be explicit, at every point, about what's simulated vs. real, so the demo doesn't overclaim.

## 5. Non-goals (for this POC)

- Real BLE hardware / physical device.
- Production-grade scale, multi-tenant security, or regulatory (HIPAA/FDA) compliance.
- A polished native mobile app (web app stands in — see architecture doc §6).
- ML-based insights (v1 analytics is rule-based).

## 6. Scope: functional requirements by layer

### Device / Firmware (simulated)
- Continuously generates realistic heart-rate and step-count data (see [03_Technical_PRD_Firmware_Simulator.md](./03_Technical_PRD_Firmware_Simulator.md)).
- Models device state (idle, advertising, connected, streaming, low-battery) the way real firmware would.
- Exposes data over a GATT-shaped message contract so the transport can be swapped later without touching the app.

### Companion App (web, v1)
- Connect to the (simulated) device and show live heart rate + step count.
- Show historical trend (daily/weekly) once cloud sync exists (Milestone 2+).
- Surface a threshold alert (e.g., HR too high) when the analytics layer flags one.
- See [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md).

### Backend / Cloud
- Ingest readings from the app, persist them, and serve them back via API.
- Compute daily aggregates and threshold alerts.
- See [05_Technical_PRD_Backend_Cloud.md](./05_Technical_PRD_Backend_Cloud.md).

## 7. Success criteria (POC-level)

- A live demo can show: device data appearing in the app in real time → the same data persisted and visible after a refresh/new session → a trend chart over multiple simulated days → an alert firing correctly.
- Anyone reviewing the repo can see, in the architecture doc and technical PRDs, exactly what's simulated vs. real and why, without needing it explained verbally.
- Each milestone (see [07_Milestone_Plan.md](./07_Milestone_Plan.md)) is demoable on its own — no "everything only works if you skip to the last milestone."

## 8. Assumptions & constraints

Full list in [01_Architecture_Overview.md](./01_Architecture_Overview.md) §5. Headline ones:
- No physical hardware; firmware behavior is simulated but structured like real firmware.
- Company's actual assignment brief/deadline hasn't arrived yet — scope defined provisionally and will be reconciled once received.
- Lean-first build order (§6 of architecture doc): simplest viable component at every layer first, realism upgrades only if time permits.

## 9. Risks

- **Scope creep across layers** — mitigated by strict milestone gating (nothing in M2 starts before M1 demos cleanly).
- **Assignment brief arrives late with different requirements** — mitigated by keeping the architecture generic/standard rather than over-fitting to assumptions; revisit scope immediately on receipt.
- **Over-engineering the simulator** — mitigated by defaulting to the standalone-service approach and treating the embedded-emulator route as strictly optional.

## 10. Out of scope / future work

SpO2, sleep staging, native mobile app with real BLE, real embedded firmware on physical MCU, ML-based insights, multi-tenant auth, HIPAA-grade compliance, admin/fleet dashboard beyond a minimal stub.
