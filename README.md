# Smart Wearables Platform — POC

Interview-assignment POC: a simulated fitness wearable → companion web app → cloud backend → analytics, built in demoable milestones. Full design docs live in [`docs/`](./docs) — start with [`docs/01_Architecture_Overview.md`](./docs/01_Architecture_Overview.md) and [`docs/07_Milestone_Plan.md`](./docs/07_Milestone_Plan.md). Project history is tracked continuously in [`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md).

## Repo layout

```
wearables-poc/
├── docs/                 # architecture, PRDs, wireframes, milestones, journey log
├── firmware-simulator/   # stands in for device firmware (see docs/03_...)
├── sdk/                  # reusable client library abstracting the BLE protocol (see docs/12_...)
├── backend/              # ingestion, storage, analytics API (see docs/05_...)
├── companion-app/        # web app, "Pulse" (see docs/04_...)
├── docker-compose.yml    # optional Postgres, for later (see below)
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

## Prerequisites

Install once, locally:

- **Python 3.11+** — `brew install python@3.11` (macOS)
- **Node.js LTS** — `brew install node`
- **Git** and **GitHub CLI** (`gh`) — already covered if you followed the repo-creation steps earlier
- **Docker Desktop** — only if/when you want Postgres instead of the SQLite default (see below); not needed to start

Nothing else is required to begin — no cloud account, no paid service.

## Environment setup

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env   # defaults to SQLite — no Docker needed yet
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

**Single command** (once the one-time environment setup above is done):

```bash
./scripts/run_demo.sh
```

Starts the firmware simulator, backend, and companion app together, then open `http://localhost:5173`. Ctrl-C stops all three cleanly. See [`docs/11_Milestone_2_Explained.html`](./docs/11_Milestone_2_Explained.html) §7 for what to click through once it's running (including the persistence-proof step).

If a port's already in use from a previous run that didn't shut down cleanly: `lsof -i :8765 -i :8000 -i :5173` to find the stray process, then `kill -9 <PID>`.

**Three separate terminals** (useful when you want to watch each component's logs on its own, or restart just one): see the same doc, same section, for the manual per-terminal commands.

## Should you use Docker?

Only for infrastructure, not for the app code itself — containerizing Python/Node during development just slows down the edit-run loop for no benefit at this scale. Concretely:

- **Now (M1–M3):** run the firmware simulator, backend, and app directly with the local runtimes above (`./scripts/run_demo.sh`, or the three terminals). The backend defaults to SQLite — a single file, zero install, nothing to start or stop.
- **Later (M4, or whenever you want Postgres parity):** `docker compose up -d` starts Postgres (+ Adminer for poking at it) and you flip `DATABASE_URL` in `backend/.env` — see `.env.example`. This is exactly the "adapter swap" the clean-architecture doc describes: the application code doesn't change, only which adapter/config it's pointed at.

## Testing

- `pytest` in `backend/` and `firmware-simulator/`, with two markers (see each component's `pytest.ini`):
  - `unit` — domain/application layers, no I/O, fast.
  - `integration` — adapter-level tests that hit a real DB/transport.
- `vitest` in `companion-app/` and `sdk/`.

## What's next

M1 (walking skeleton), M2 (cloud persistence), and M3 (BLE protocol + SDK) are done and demoed. The remaining path per [`docs/07_Milestone_Plan.md`](./docs/07_Milestone_Plan.md): a system-review pass and the demo video. M4 (analytics/trends) and M5 (multi-user/admin) are Flex — attempted only if there's time left over.
