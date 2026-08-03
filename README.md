# Smart Wearables Platform — POC

Interview-assignment POC: a real ESP32-C6 fitness wearable → React Native companion app → cloud backend, built in demoable milestones, delivered end-to-end over genuine Bluetooth.

**Quick links:** [`docs/14_System_Design_Document.html`](./docs/14_System_Design_Document.html) (the one doc to read if you only read one — architecture, decisions, the SDK) · [`scripts/setup.sh`](./scripts/setup.sh) (install everything) · [`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md) (full project history). See "Documentation guide" below for the rest of `docs/`.

## Repo layout

```
wearables-poc/
├── docs/                   # architecture, PRDs, wireframes, milestones, journey log
├── firmware-esp32/         # real BLE firmware for an ESP32-C6 board (see docs/15_...)
├── sdk/                    # reusable client library abstracting the BLE protocol (see docs/12_...)
├── backend/                # ingestion + storage API (see docs/05_...)
├── companion-core/         # shared domain/application layer (view-state reducer, useLiveView), consumed by companion-app-native
├── companion-app-native/   # React Native app — real BLE central over the SDK
├── proto/                  # control.proto — the Control Point channel's shared wire schema
├── .env.example
└── .gitignore
```

`backend/` follows the same internal layout as every other component — see [`docs/08_Engineering_Principles_Clean_Architecture.md`](./docs/08_Engineering_Principles_Clean_Architecture.md):

```
<component>/
├── domain/        # pure business rules — no imports from adapters or frameworks
├── application/    # use cases + port interfaces
├── adapters/       # port implementations (DB, transport, external APIs)
├── delivery/       # HTTP routes / CLI entry points
└── tests/
```

## Documentation guide

Start here, in this order:

1. **This README** — repo layout, setup, how to run the demo.
2. **[`docs/14_System_Design_Document.html`](./docs/14_System_Design_Document.html)** — the single consolidated design document: architecture, clean-architecture rationale, the SDK's role, a decision log with trade-offs, and per-feature data-flow diagrams. Read this one if you only read one.
3. **[`docs/07_Milestone_Plan.md`](./docs/07_Milestone_Plan.md)** — what's built and current status.

Deeper dives, if useful:

- **[`docs/09_Block_Diagrams.html`](./docs/09_Block_Diagrams.html)** — block/data-flow diagrams per component, including a real bug traced across every layer as a worked example.
- **[`docs/15_BLE_SDK_Deep_Dive.html`](./docs/15_BLE_SDK_Deep_Dive.html)** — the full BLE protocol/SDK writeup: GATT profile, GAP lifecycle, both SDKs' internal architecture, the protobuf migration, real bugs found on hardware, and rehearsed interview Q&A.
- **[`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md)** — full project history: every decision, bug, and course-correction, in chronological order.
- **Per-component technical PRDs** — [`01_Architecture_Overview.md`](./docs/01_Architecture_Overview.md), [`02_PRD_Master.md`](./docs/02_PRD_Master.md), [`04_Technical_PRD_Companion_App.md`](./docs/04_Technical_PRD_Companion_App.md), [`05_Technical_PRD_Backend_Cloud.md`](./docs/05_Technical_PRD_Backend_Cloud.md), [`06_Wireframes.md`](./docs/06_Wireframes.md), [`08_Engineering_Principles_Clean_Architecture.md`](./docs/08_Engineering_Principles_Clean_Architecture.md), [`12_Technical_PRD_SDK.md`](./docs/12_Technical_PRD_SDK.md) — the detailed spec behind any one piece, if wanted.

## Prerequisites

Install once, locally:

- **Python 3.11+** — `brew install python@3.11` (macOS)
- **Node.js LTS** — `brew install node`
- **Git**
- A real ESP32-C6 board and a physical phone (see "Real-hardware demo" below) — this project's whole demo runs over genuine Bluetooth, not a mocked stand-in.

Nothing else is required to begin — no cloud account, no paid service.

## Environment setup

**Single command** — [`scripts/setup.sh`](./scripts/setup.sh) (installs everything below, skipping anything already set up — safe to re-run any time):

```bash
./scripts/setup.sh
```

Creates `backend/.venv` with its Python dependencies, runs `npm install` in `sdk/`, and creates `backend/.env` from its `.env.example`. Then skip straight to [Real-hardware demo](#real-hardware-demo-esp32--physical-phone-real-bluetooth) below.

**Per-component**, if you'd rather run these by hand or need to troubleshoot one piece:

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env   # defaults to SQLite, zero install
```

### SDK

```bash
cd sdk
npm install
```

## Real-hardware demo (ESP32 + physical phone, real Bluetooth)

This is the project's one demo path: a physical ESP32-C6 running `firmware-esp32/`, connected over real Bluetooth to `companion-app-native` running on a physical phone. **Both ends must be physical devices** — neither the iOS Simulator nor the Android Emulator has a real Bluetooth radio, a permanent platform restriction, not a config gap.

### 1. One-time toolchain setup

**ESP32 (macOS/Linux):**
```bash
./scripts/setup.sh --esp32
# or, on its own:
./scripts/setup_esp32_toolchain.sh
```
**ESP32 (Windows** — PowerShell, not cmd.exe, since Espressif's own `eim` tool only supports PowerShell there**):**
```powershell
.\scripts\setup_esp32_toolchain.ps1
```
Installs [Espressif's ESP-IDF Installation Manager](https://docs.espressif.com/projects/idf-im-cli/en/latest/installation.html) (`eim`), the toolchain for the target chip, and does a first build of `firmware-esp32/`.

**React Native (macOS only, since it builds for iOS):**
```bash
./scripts/setup_react_native_toolchain.sh
```
Installs Watchman, CocoaPods (via rbenv, not system Ruby), a JDK, and the Android command-line SDK — everything `companion-app-native/` needs to actually build, beyond Xcode itself (install separately from the App Store if missing).

### 2. Flash the firmware

```bash
cd firmware-esp32
idf.py -p <PORT> flash        # e.g. /dev/cu.usbmodem101 on macOS
```
Confirm it's actually running (not stuck in the ROM bootloader) by watching the serial boot log — look for `sampling: sampling started` and `NimBLE: GAP procedure initiated: advertise`:
```bash
idf.py -p <PORT> monitor
```

### 3. Start the backend (reachable from the phone's Wi-Fi, not just localhost)

```bash
cd backend
.venv/bin/uvicorn delivery.main:app --host 0.0.0.0 --port 8000
```
`--host 0.0.0.0` is required here — the uvicorn default (`127.0.0.1`) only accepts connections from this machine itself, which silently makes it unreachable from a phone on the same Wi-Fi network, with no error to explain why.

### 4. Point the app at your Mac's backend

`companion-app-native/App.tsx`'s `config.backendUrl` uses your Mac's `.local` mDNS hostname (e.g. `http://Keus-Lap-1093.local:8000`) rather than a hardcoded LAN IP — a physical phone is a genuinely separate device on the network, where `localhost` means the phone itself, not your Mac, and mDNS survives the Mac changing Wi-Fi networks (an IP wouldn't). Reliable on iOS; not yet a cross-platform fix (Android doesn't resolve `.local` the same way, and mDNS can be blocked on locked-down networks) — a real service-discovery swap (e.g. `react-native-zeroconf`) is a known follow-up, not yet done.

### 5. Build and run on a physical phone

```bash
cd companion-app-native
npx react-native start                        # Metro, in its own terminal
npx react-native run-ios --device "<Your iPhone's name>"
# or: npx react-native run-android, with an Android phone connected via USB
```
The phone needs to be unlocked and, on first run, the app needs Bluetooth + local-network permission grants — accept those prompts before tapping Connect.

### 6. Demo it

Tap Connect on Onboarding. The device-status pill should reach "Connected" within a few seconds, with heart rate and step count streaming live from the real board. The Live screen's Activity controls (`ActivityControls.tsx` — Workout/Rest/Sleep) send a real Control Point command (`setActivityMode`, protobuf-encoded) over the same connection — a genuine GATT write, not a mocked stand-in.

See `docs/00_Journey_Log.md`'s 2026-07-31 entries for the full live-debugging trail if something doesn't connect (a stuck bootloader, a library/New-Architecture incompatibility, and a firmware GATT flag were the three real issues hit getting here) and `docs/12_Technical_PRD_SDK.md` §7 / `docs/15_BLE_SDK_Deep_Dive.html` §11 for the technical writeups.

**If the scan can't find the device at all** (the on-screen debug overlay shows `scan window closed (6s) with no match` with zero `scan result:` lines logged — meaning the phone's scan found *no* Bluetooth devices whatsoever, not just a name mismatch): check that the phone isn't in **Low Power Mode** first. iOS silently suspends background BLE scanning under Low Power Mode, which looks exactly like a dead/unreachable device but is a phone setting, not a firmware or app bug — see `docs/00_Journey_Log.md`'s 2026-08-03 entry.

## Testing

- `pytest` in `backend/` (see its `pytest.ini` for the `unit`/`integration` markers).
- `vitest` in `sdk/` and `companion-core/`.
- `jest` in `companion-app-native/`.
