# Smart Wearables Platform — Architecture Overview

**Project:** Smart Wearables Platform (POC)
**Scope:** Fitness/health wrist-worn tracker (heart rate, SpO2, steps, sleep)
**Author:** Agnivo
**Date:** 2026-07-15
**Status:** Draft v1 — for review before PRD phase

---

## 1. Why this shape

Every commercial wearable platform (Fitbit, Whoop, Garmin, Oura) converges on the same layered architecture regardless of form factor. This is because the constraints are the same everywhere: the device is battery- and compute-constrained, connectivity is intermittent, and the value (insights, trends, coaching) only exists once data reaches the cloud and is joined across time. The layers below reflect that convergence rather than an arbitrary choice.

## 2. Layered architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│  L8  Admin / Analytics Dashboard   (ops view, device fleet, cohort)  │
├─────────────────────────────────────────────────────────────────────┤
│  L7  Analytics & Insight Engine    (trends, scoring, alerts, ML)     │
├─────────────────────────────────────────────────────────────────────┤
│  L6  Cloud Backend & Data Platform (ingestion, storage, APIs, auth)  │
├─────────────────────────────────────────────────────────────────────┤
│  L5  Mobile Companion App          (pairing, sync, viz, notif.)      │
├─────────────────────────────────────────────────────────────────────┤
│  L4  SDK                           (reusable client library that     │
│                                      abstracts BLE for app authors)  │
├─────────────────────────────────────────────────────────────────────┤
│  L3  Connectivity                  (BLE GATT protocol, OTA)          │
├─────────────────────────────────────────────────────────────────────┤
│  L2  Firmware                      (RTOS, sensor drivers, on-device  │
│                                      processing, power management)  │
├─────────────────────────────────────────────────────────────────────┤
│  L1  Hardware / Sensors             (PPG, accelerometer, MCU, radio) │
└─────────────────────────────────────────────────────────────────────┘
```

Data flows up (sensor → insight) and control flows down (OTA updates, config, alerts). **L4 (SDK) is new as of 2026-07-16**, added once the real assignment brief made clear that "a reusable SDK that abstracts BLE communication" is its own required deliverable, not something the mobile app can just do inline — see §7.

## 3. Component breakdown

| Layer | Component | Responsibility | Typical tech | This POC |
|---|---|---|---|---|
| L1 | Hardware | Sense raw signals, house battery/radio | MCU (nRF52/ESP32), PPG (MAX30102-class), accelerometer (ADXL345-class) | Simulated — see §5 |
| L2 | Firmware | Sample sensors, filter/derive metrics (HR from PPG, steps from accel), manage power, buffer data, expose BLE GATT server | RTOS (Zephyr/FreeRTOS), C/C++ | Simulator: real firmware-style code (state machine, sampling loop, GATT profile) running on a device emulator or as a standalone service — not on physical silicon |
| L3 | Connectivity | A real GATT profile — services/characteristics, binary encoding, MTU-aware framing, notify/write semantics, reconnection/backoff | BLE 5.x, GATT, secure pairing | Protocol is fully specified (see `03_Technical_PRD_Firmware_Simulator.md` §4) and runs over a mocked transport (no radio hardware) — the design is real even though the link isn't |
| L4 | SDK | Reusable client library exposing a transport-agnostic API (`connect`, `on('heartRate', ...)`, etc.) over the L3 protocol, so app authors never touch raw BLE/transport details | Native (Swift/Kotlin) or cross-platform (JS/TS, Rust+bindings) in production | JS/TS package (`sdk/`) — see `12_Technical_PRD_SDK.md` — wrapping a mock transport now, a real BLE transport later, same public API either way |
| L5 | Mobile App | Discover/pair device via the SDK, cache for offline, push to cloud, show real-time + historical views, push notifications | iOS/Android or cross-platform (Flutter/RN) | Web app (documented stand-in — see §7), consuming the SDK exactly as a native app would |
| L6 | Cloud Backend | Ingest device data (REST/MQTT), auth device + user identity, validate/normalize, store time-series + relational data, expose APIs to app and dashboard | API Gateway + compute (Lambda/containers), IoT broker (MQTT), time-series DB (Timestream/InfluxDB), relational DB (Postgres) for user/device metadata, object storage for raw blobs | Built for real, cloud-hosted |
| L7 | Analytics/Insights | Compute daily/weekly trends, resting HR, sleep stages, anomaly/threshold alerts, (optional) ML scoring | Batch/stream jobs, scheduled functions, simple ML (rule-based → model later) | Built for real, scoped to 2-3 metrics |
| L8 | Admin Dashboard | Fleet/device health, cohort-level analytics, debugging tool for support/ops | Web dashboard (React + charts) | Built for real, minimal |

## 4. End-to-end data flow

1. Firmware samples PPG + accelerometer on a schedule (e.g., HR every 5s, steps continuously via accel), does on-device filtering, and buffers a rolling window.
2. Firmware exposes readings via a BLE GATT characteristic (notify) when a central (the phone) is connected; if disconnected, it keeps buffering locally (bounded buffer, oldest-dropped policy) and flushes on reconnect.
3. Mobile app (BLE central) subscribes to notifications, timestamps and caches data locally (for offline resilience), and syncs to the cloud over HTTPS in batches.
4. Cloud ingestion API authenticates the request (device+user token), validates payload, writes raw readings to the time-series store, and updates device/user metadata.
5. Analytics jobs run on a schedule (or trigger on ingest) to compute derived metrics (resting HR, daily steps, sleep summary) and write results back to a queryable store.
6. Mobile app and admin dashboard read from cloud APIs (not directly from the time-series store) for both real-time-ish and historical views.
7. Alerts (e.g., abnormal HR) are evaluated in the analytics layer and pushed to the app via push notification service.

## 5. POC assumptions (no physical hardware)

Since sensors won't be real, the honest and defensible approach — and the one that best showcases firmware experience — is to still write real firmware-style code, just running against a simulated sensor source instead of physical silicon. Concretely:

- **Device simulation:** a firmware-style module (state machine, sampling loop, BLE GATT server, OTA stub) built either (a) on an embedded simulator/emulator (e.g., Zephyr on QEMU, or Renode) if we want to demo actual embedded toolchain, or (b) as a standalone service in C/C++ or Python that mimics the same structure and timing, exposing data over a local transport that stands in for BLE. Recommendation: **(b)**, since it's faster to build and demo, and the mobile app / cloud layers can't tell the difference — the architecture is unaffected. **(a)** is a stretch goal if time permits, since it's a stronger interview signal for firmware depth.
- **Sensor data realism:** synthetic PPG and accelerometer waveforms generated with realistic noise, resting/active HR ranges, and diurnal patterns (not just random numbers) so downstream analytics have something meaningful to compute on.
- **Single device type, single unit:** one simulated wearable per demo user (not a fleet), though the backend schema will support many.
- **Metrics scope:** heart rate, step count, and sleep (derived from accelerometer stillness windows) as the three metrics for the POC. SpO2 is a stretch goal (needs a second synthetic waveform).
- **Connectivity:** BLE pairing/reconnection logic is modeled in code and testable — originally scoped with the physical radio layer left out, but **superseded 2026-07-31**: a real ESP32-C6 + NimBLE GATT server and a real BLE central (React Native app) were built and verified live over genuine Bluetooth. See §6's table below and `docs/12_Technical_PRD_SDK.md` §9 / `docs/03_Technical_PRD_Firmware_Simulator.md` §9.
- **Security/compliance:** standard auth (token-based) and encryption in transit/at rest will be implemented; HIPAA/regulatory-grade compliance is explicitly out of scope for a POC and will be called out as future work.
- **Cloud provider:** one provider (AWS assumed as default, cloud-agnostic where easy) to keep infra simple; not a multi-cloud design.
- **Scale:** designed to demonstrate the right shape (multi-tenant schema, queue-based ingestion) but load-tested for demo scale only, not production scale.

These assumptions will be stated explicitly in the PRD and demoed transparently — i.e., the demo will show and say "this is a simulated device" rather than implying real hardware.

## 6. Build order: lean v1, upgrade later

Decision rule (per Agnivo): **start with whatever is least effort but still genuinely demoable, then swap in more realistic components as time permits.** Every component below is chosen so the *interfaces* (data contracts, message shapes) stay stable while the *implementation* gets upgraded — nothing downstream should need to change when a component is swapped.

**Updated 2026-07-31:** several "upgrade path" cells below are no longer aspirational — they shipped and were verified against real hardware (branch `ble-hardware-port`), marked **Done** inline. The table is kept as originally written otherwise, since it's still the right reference for what was deliberately deferred vs. what's now real.

| Component | v1 (lean, build first) | Upgrade path (only if time permits) |
|---|---|---|
| Metrics | Heart rate + step count only | Add sleep (accel stillness windows), then SpO2 |
| Firmware layer | Standalone simulator service (state machine + synthetic waveforms), speaking a real GATT profile over a plain transport | **Done (2026-07-31):** real MCU port — `firmware-esp32/`, ESP32-C6 + ESP-IDF/NimBLE, same domain logic ported from Python to C, flashed and verified live (not QEMU/Renode emulation — actual silicon) |
| Connectivity (BLE protocol) | **Real GATT profile, mocked radio** — services/characteristics/UUIDs, binary encoding, MTU framing, notify/write semantics all genuinely designed (see `03_...` §4), carried over a local socket instead of an actual radio | **Done (2026-07-31):** same protocol, real NimBLE stack on the ESP32 side and real Web Bluetooth / `react-native-ble-manager` on the client side — the protocol design didn't change, only what carries its bytes, exactly as predicted here |
| SDK | JS/TS package wrapping the mocked transport behind a transport-agnostic public API (`connect`, `on(event, cb)`, `sendControl`) | **Done (2026-07-29/30):** two real-BLE `Transport` adapters added — `BleTransport.js` (Web Bluetooth) and `BleTransportNative.js` (native; built against `react-native-ble-plx`, swapped to `react-native-ble-manager` 2026-07-31 after a real New Architecture incompatibility — see `12_...` §9) — public API unchanged, confirming the port design held under a second and third real implementation |
| Companion app | Web app (React), consuming the SDK — fastest to build/demo, zero app-store/pairing friction | **Done (2026-07-30/31):** `companion-app-native/` (React Native, not Flutter — Agnivo's explicit choice, "so I have control over everything related to BLE"), sharing `companion-core/`'s domain/application layer with the web app unchanged, hardware-verified live 2026-07-31 |
| Backend | Single lightweight service (FastAPI/Express) + Postgres/SQLite, plain REST ingestion | Managed IoT broker (MQTT/AWS IoT Core), time-series DB (Timestream/InfluxDB) |
| Auth | Single demo user/device, simple token | Multi-user auth (Cognito/Auth0), device provisioning flow |
| Analytics | Rule-based daily aggregates + threshold alert | Sleep staging, anomaly detection, ML scoring |
| Admin dashboard | Deferred to a later milestone | Fleet view, cohort analytics |

This resolves the open questions from the first draft — decisions below.

## 7. Resolved decisions

- **Metrics scope:** heart rate + steps for the walking skeleton; sleep and SpO2 added in later milestones.
- **Firmware simulation:** a standalone service (not a full embedded toolchain) for v1, since it's fastest and the app/cloud can't tell the difference; the embedded-emulator route is a stretch goal.
- **Mobile app:** a web app, not native — confirmed after the real brief arrived and explicitly weighed the trade-off (the brief says "mobile application," but allows simulation/mocking generally, and the SDK/BLE-protocol work matters far more to evaluation than the app's shell technology). Documented here as a deliberate, discussed decision, not an assumption.
- **BLE protocol (2026-07-16, post-brief):** the real assignment brief bolds "BLE communication protocol" and lists it as a top evaluation criterion, so what was originally a cosmetic "GATT-shaped JSON" contract (M1/M2) is being upgraded to a genuinely specified GATT profile — real service/characteristic UUIDs, binary (not JSON) encoding, MTU-aware framing, notify semantics — while keeping the radio itself mocked, which the brief explicitly allows. See `03_Technical_PRD_Firmware_Simulator.md` §4.
- **SDK (2026-07-16, post-brief):** "a reusable SDK that abstracts BLE communication" is its own required deliverable in the real brief and was missing from the original plan entirely. Added as a new component (L4) — see `12_Technical_PRD_SDK.md`. Scoped as milestone M3, before analytics, since it's more heavily weighted in evaluation.

---

**Standing engineering rules for implementation:** all code follows clean/hexagonal architecture (see [08_Engineering_Principles_Clean_Architecture.md](./08_Engineering_Principles_Clean_Architecture.md)) so any layer or component can be replaced or debugged in isolation — this is what makes the lean-v1-then-upgrade table above actually cheap to execute. Data flow per module is diagrammed in [09_Block_Diagrams.html](./09_Block_Diagrams.html). Project history is tracked continuously in [00_Journey_Log.md](./00_Journey_Log.md).
