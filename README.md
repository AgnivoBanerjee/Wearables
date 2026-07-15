# Smart Wearables Platform — POC

Interview-assignment POC: a simulated fitness wearable → companion web app → cloud backend → analytics, built in demoable milestones. Full design docs live in [`docs/`](./docs) — start with [`docs/01_Architecture_Overview.md`](./docs/01_Architecture_Overview.md) and [`docs/07_Milestone_Plan.md`](./docs/07_Milestone_Plan.md). Project history is tracked continuously in [`docs/00_Journey_Log.md`](./docs/00_Journey_Log.md).

## Repo layout

```
wearables-poc/
├── docs/                 # architecture, PRDs, wireframes, milestones, journey log
├── firmware-simulator/   # stands in for device firmware (see docs/03_...)
├── backend/              # ingestion, storage, analytics API (see docs/05_...)
├── companion-app/        # web app (see docs/04_...)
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

### Companion app

Not scaffolded yet on purpose — a hand-written `package.json` is more likely to drift from what Vite actually expects than just running its generator. When you're ready (Milestone 1):

```bash
npm create vite@latest companion-app -- --template react
cd companion-app
npm install
npm install -D vitest @testing-library/react @testing-library/jest-dom
```

See `companion-app/README.md` for the same instructions in place.

## Should you use Docker?

Only for infrastructure, not for the app code itself — containerizing Python/Node during development just slows down the edit-run loop for no benefit at this scale. Concretely:

- **Now (M1–M3):** run the firmware simulator, backend, and app directly with the local runtimes above. The backend defaults to SQLite — a single file, zero install, nothing to start or stop.
- **Later (M4, or whenever you want Postgres parity):** `docker compose up -d` starts Postgres (+ Adminer for poking at it) and you flip `DATABASE_URL` in `backend/.env` — see `.env.example`. This is exactly the "adapter swap" the clean-architecture doc describes: the application code doesn't change, only which adapter/config it's pointed at.
- **If you want a single command that spins up the whole stack for a demo,** that's the point to add a `docker-compose.yml` service per component (backend, app) alongside Postgres — worth doing once the code exists, not before.

## Testing

- `pytest` in `backend/` and `firmware-simulator/`, with two markers (see each component's `pytest.ini`):
  - `unit` — domain/application layers, no I/O, fast.
  - `integration` — adapter-level tests that hit a real DB/transport.
- `vitest` in `companion-app/` once scaffolded.

## What's next

Implementation, milestone by milestone, via Claude Code — see [`docs/07_Milestone_Plan.md`](./docs/07_Milestone_Plan.md) for the sequence and demo criteria for each.
