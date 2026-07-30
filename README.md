# Smart Wearables Platform — POC

Interview-assignment POC: a simulated fitness wearable → companion web app → cloud backend, built in demoable milestones.

**Quick links:** [`docs/14_System_Design_Document.html`](./docs/14_System_Design_Document.html) (the one doc to read if you only read one — architecture, decisions, the SDK) · [`scripts/setup.sh`](./scripts/setup.sh) (install everything) · [`scripts/run_demo.sh`](./scripts/run_demo.sh) (run the demo) · [`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md) (full project history). See "Documentation guide" below for the rest of `docs/`.

## Repo layout

```
wearables-poc/
├── docs/                   # architecture, PRDs, wireframes, milestones, journey log
├── firmware-simulator/     # stands in for device firmware (see docs/03_...)
├── firmware-esp32/         # real BLE firmware for an ESP32-C6 board (see docs/03_... §9)
├── sdk/                    # reusable client library abstracting the BLE protocol (see docs/12_...)
├── backend/                # ingestion + storage API (see docs/05_...)
├── companion-core/         # shared domain/application layer (view-state reducer, useLiveView) — one implementation, two UIs
├── companion-app/          # web app, "Pulse" (see docs/04_...) — react-dom delivery over companion-core
├── companion-app-native/   # React Native app — same companion-core, react-native delivery + native BLE
├── .env.example
└── .gitignore
```

`firmware-simulator/` and `backend/` each follow the same internal layout — see [`docs/08_Engineering_Principles_Clean_Architecture.md`](./docs/08_Engineering_Principles_Clean_Architecture.md):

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
- **[`docs/10_Milestone_1_Explained.html`](./docs/10_Milestone_1_Explained.html)**, **[`docs/11_Milestone_2_Explained.html`](./docs/11_Milestone_2_Explained.html)**, **[`docs/13_Milestone_3_Explained.html`](./docs/13_Milestone_3_Explained.html)** — narrative walkthroughs per milestone (system → component → internals), each with a manual demo script.
- **[`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md)** — full project history: every decision, bug, and course-correction, in chronological order.
- **Per-component technical PRDs** — [`01_Architecture_Overview.md`](./docs/01_Architecture_Overview.md), [`02_PRD_Master.md`](./docs/02_PRD_Master.md), [`03_Technical_PRD_Firmware_Simulator.md`](./docs/03_Technical_PRD_Firmware_Simulator.md), [`04_Technical_PRD_Companion_App.md`](./docs/04_Technical_PRD_Companion_App.md), [`05_Technical_PRD_Backend_Cloud.md`](./docs/05_Technical_PRD_Backend_Cloud.md), [`06_Wireframes.md`](./docs/06_Wireframes.md), [`08_Engineering_Principles_Clean_Architecture.md`](./docs/08_Engineering_Principles_Clean_Architecture.md), [`12_Technical_PRD_SDK.md`](./docs/12_Technical_PRD_SDK.md) — the detailed spec behind any one piece, if wanted.

## Prerequisites

Install once, locally:

- **Python 3.11+** — `brew install python@3.11` (macOS)
- **Node.js LTS** — `brew install node`
- **Git**

Nothing else is required to begin — no cloud account, no paid service.

## Environment setup

**Single command** — [`scripts/setup.sh`](./scripts/setup.sh) (installs everything below, skipping anything already set up — safe to re-run any time):

```bash
./scripts/setup.sh
```

Creates `firmware-simulator/.venv` and `backend/.venv` with their Python dependencies, runs `npm install` in `sdk/` then `companion-app/` (in that order, since the app depends on the SDK as a local package), and creates both `.env` files from their `.env.example`s. Then skip straight to [Running the demo](#running-the-demo) below.

**Per-component**, if you'd rather run these by hand or need to troubleshoot one piece:

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env   # defaults to SQLite, zero install
```

### Firmware simulator

```bash
cd firmware-simulator
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### SDK

```bash
cd sdk
npm install
```

### Companion app

Depends on `sdk/` as a local file dependency (`file:../sdk` in `package.json`) — install the SDK first.

```bash
cd companion-app
npm install
cp .env.example .env   # simulator/backend URLs; defaults match the local setup above
```

## Running the demo

**Single command** — [`scripts/run_demo.sh`](./scripts/run_demo.sh) (once the one-time environment setup above is done):

```bash
./scripts/run_demo.sh
```

Starts the firmware simulator, backend, and companion app together, then open `http://localhost:5173`. Ctrl-C stops all three cleanly. See [`docs/11_Milestone_2_Explained.html`](./docs/11_Milestone_2_Explained.html) §7 for what to click through once it's running (including the persistence-proof step).

If a port's already in use from a previous run that didn't shut down cleanly: `lsof -i :8765 -i :8000 -i :5173` to find the stray process, then `kill -9 <PID>`.

**Three separate terminals** (useful when you want to watch each component's logs on its own, or restart just one): see the same doc, same section, for the manual per-terminal commands.

**Operator-console version** (for presenting the demo live, without a visible terminal): once the three services are running (either way above), open `companion-app/demo-control.html` instead of `http://localhost:5173` directly — it embeds the real app as a phone-styled frame next to Activity buttons (Workout/Rest/Sleep) that send genuine device control commands, so you can narrate a live mode change without touching a keyboard.

## Real-hardware demo (ESP32 + physical phone, real Bluetooth)

The demo above is entirely mocked (WebSocket + Web app) — genuinely useful for iterating, but not what shows off the actual BLE protocol/SDK work. This section runs the real thing: a physical ESP32-C6 running `firmware-esp32/`, connected over real Bluetooth to `companion-app-native` running on a physical phone. **Both ends must be physical devices** — neither the iOS Simulator nor the Android Emulator has a real Bluetooth radio, a permanent platform restriction, not a config gap.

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

### 4. Point the app at your Mac's real LAN IP

`companion-app-native/App.tsx`'s `config.backendUrl` is a hardcoded IP (`http://<your-lan-ip>:8000`) — a physical phone is a genuinely separate device on the network, where `localhost` means the phone itself, not your Mac. Find your current IP (`ipconfig getifaddr en0` on macOS) and update it if it's changed since the last demo (a different Wi-Fi network, e.g.) — this is the single most likely thing to silently break between demo runs.

### 5. Build and run on a physical phone

```bash
cd companion-app-native
npx react-native start                        # Metro, in its own terminal
npx react-native run-ios --device "<Your iPhone's name>"
# or: npx react-native run-android, with an Android phone connected via USB
```
The phone needs to be unlocked and, on first run, the app needs Bluetooth + local-network permission grants — accept those prompts before tapping Connect.

### 6. Demo it

Tap Connect on Onboarding. The device-status pill should reach "Connected" within a few seconds, with heart rate and step count streaming live from the real board. Sending a Control Point command for real (e.g. `setActivityMode`) isn't wired into this app's UI yet — `companion-app/demo-control.html`'s Activity buttons are the mocked-demo equivalent of that same real GATT opcode.

See `docs/00_Journey_Log.md`'s 2026-07-31 entries for the full live-debugging trail if something doesn't connect (a stuck bootloader, a library/New-Architecture incompatibility, and a firmware GATT flag were the three real issues hit getting here) and `docs/12_Technical_PRD_SDK.md` §9 / `docs/03_Technical_PRD_Firmware_Simulator.md` §9 for the technical writeups.

## SDK standalone demo

Proves the SDK works with zero app UI involved — the literal Milestone 3 demo criterion (a reusable client library, not something baked into the app). With the firmware simulator running (either via `./scripts/run_demo.sh` above, or on its own — `cd firmware-simulator && source .venv/bin/activate && python -m delivery.cli`):

```bash
node sdk/examples/standalone-demo.js
```

Connects, streams live heart-rate/step-count/battery events straight to the console for 5 seconds, sends a real `setPlaybackSpeed(10x)` control command and shows the heart rate visibly speed up in response (proof the round-trip does real work, not just echoes a response), then disconnects cleanly. See [`sdk/examples/standalone-demo.js`](./sdk/examples/standalone-demo.js).

## Testing

- `pytest` in `backend/` and `firmware-simulator/`, with two markers (see each component's `pytest.ini`):
  - `unit` — domain/application layers, no I/O, fast.
  - `integration` — adapter-level tests that hit a real DB/transport.
- `vitest` in `companion-app/` and `sdk/`.
