# Journey Log — Smart Wearables Platform (POC)

This file is an append-only record of what happened and why, kept up to date automatically as the project progresses — not something Agnivo needs to ask for. Every meaningful step (a design decision, a scope change, a milestone landing, a setback) gets an entry here, in plain language, so the project's history is reconstructible without digging through chat.

---

**2026-07-15 — Kickoff & architecture**
Scoped the POC as a fitness/health wearable tracker (heart rate, steps, sleep). Researched standard wearables reference architecture and wrote `01_Architecture_Overview.md`: a 7-layer breakdown (hardware → firmware → connectivity → app → cloud backend → analytics → dashboard) with an explicit end-to-end data flow and POC assumptions (no physical hardware — firmware is simulated but structured like real firmware, since Agnivo has firmware experience and this is the strongest signal for it).

**2026-07-15 — Lean-first build order locked in**
Agnivo set the guiding rule for every future technical decision: start with whatever is least effort but still genuinely demoable, then upgrade components later if time permits. Locked v1 choices: heart rate + steps only (sleep/SpO2 later), firmware simulator as a standalone Python service (not a full embedded toolchain), companion app as a web app (not native), backend as a single REST service + Postgres/SQLite (not a managed IoT broker). Wrote the Master PRD, three technical PRDs (firmware simulator, companion app, backend/cloud), wireframes, and a 5-milestone plan (M1 walking skeleton → M2 cloud persistence → M3 analytics/trends/alerts → M4 multi-user + admin stub → M5 stretch realism upgrades), each milestone independently demoable.

**2026-07-15 — Standing engineering rules added**
Agnivo asked for three additional standing rules, applied from here on: (1) this journey log, maintained without being asked; (2) all code must follow clean/hexagonal architecture (domain → application → adapters), so any layer or component can be replaced or debugged in isolation — this is the mechanism that makes the lean-v1-then-upgrade build order actually cheap to execute; (3) a block/data-flow diagram per module and sub-module, alongside the architecture. Wrote `08_Engineering_Principles_Clean_Architecture.md` and `09_Block_Diagrams.md` to cover these. Also started setting up a private GitHub repo (company GitHub account, not visible to the rest of the org) — pending clarification on account type and how credentials should be handled, since no GitHub connector is available in this environment.

**2026-07-15 — GitHub setup: guidance handed off**
Confirmed the repo should live inside the company's GitHub Organization. Flagged the real constraint: GitHub org owners/admins can typically still see private repos inside their own org regardless of collaborator settings, so "not visible to anybody else in the organisation" is only fully guaranteed by hosting outside the org (a personal account). Agnivo opted to run repo creation himself (keeps credentials out of this session); gave exact `git`/`gh` commands for both the org-hosted route (with the visibility caveat) and the personal-account route (genuine invisibility), for him to choose based on which guarantee actually matters here.

**2026-07-16 — Worked example added to the block diagrams**
Walked Agnivo through clean architecture using a concrete feature (high-HR alert: ingest 148 bpm → domain rule fires → alert persisted → app fetches and displays it later). Added this as a Mermaid diagram (`09_Block_Diagrams.md` §5) alongside the abstract layer diagrams, so there's now one example tying the architecture principle to real data moving through real layers.

**2026-07-16 — Corrected an error in the clean architecture doc**
Agnivo caught that `08_Engineering_Principles_Clean_Architecture.md` §2 had a wrong diagram (`Delivery → Adapters → Application → Domain`), implying Delivery calls Adapters directly. Fixed by splitting the diagram into two: call flow (Delivery → Application → Domain, and separately Application → Adapters via Ports, with Application as the hub) and dependency/import direction (same, except Adapters point inward by implementing Application/Domain-owned port interfaces — dependency inversion). Agnivo's own restated understanding of the flow was correct; the doc was wrong, not the concept.

**2026-07-16 — Dev environment scaffolded**
Set up the repo for local development: moved the 10 design docs into `docs/`, added root `README.md`, `.gitignore`, `.env.example`, and an optional `docker-compose.yml` (Postgres + Adminer). Scaffolded `backend/` and `firmware-simulator/` with `requirements.txt`, `pytest.ini` (unit/integration markers), and empty domain/application/adapters/delivery folders with docstring placeholders pointing back to the clean-architecture doc. Left `companion-app/` unscaffolded on purpose — a README with the exact `npm create vite` command instead of a hand-written `package.json`.

Decision: app code (Python, Node) runs natively during development for a fast edit-run loop; Docker is reserved for infrastructure only — Postgres, brought up on demand via `docker compose up -d` once Postgres parity is wanted (M4+), not required before then since the backend defaults to SQLite.

**2026-07-16 — CLAUDE.md added for Claude Code handoff**
Confirmed Claude Code has no built-in cross-session project-management dashboard (as of mid-2026) — sessions are the organizing unit, with Agent View for background sessions, but no milestone tracker. Our `docs/00_Journey_Log.md` + `docs/07_Milestone_Plan.md` are the actual mechanism for that, so wrote root `CLAUDE.md` (auto-loaded every Claude Code session) as a short pointer file: reading order into `docs/`, the four standing rules (clean architecture, journey log upkeep, lean-first build order, per-module diagrams), and current status. Next step is starting Milestone 1 in Claude Code itself.

**2026-07-16 — Milestone 1 kicked off**
Started M1 (walking skeleton) implementation via Claude Code. Before writing code, nailed down the concrete domain model inventory for both components and added it to `09_Block_Diagrams.md` §6: firmware simulator gets four value objects (`HeartRateReading`, `StepReading`, `BatteryLevel`, `DeviceStatus`) plus `WaveformGenerator`, `StepCadenceModel`, `ConnectionStateMachine`, and a domain-owned `ReadingBuffer` (bounded ring buffer — classified as domain, not adapter, since the oldest-dropped policy is a business rule, not an I/O concern); companion app collapses domain/application into a single `LiveViewState` + reducer per the clean-architecture doc's guidance that thin view-state logic doesn't need separate folders yet. Next: implementation plan for the actual code, then build.

**2026-07-16 — Milestone 1 landed**
Built and demoed the walking skeleton end to end. Firmware simulator (`firmware-simulator/`): domain layer (`HeartRateReading`/`StepReading`/`BatteryLevel`/`DeviceStatus`, `WaveformGenerator`, `StepCadenceModel`, `ConnectionStateMachine`, `ReadingBuffer`), application layer (`SamplingUseCase` behind `ReadingsSink`/`ClockSource` ports), adapters (`WebSocketReadingsSink`, `SystemClock`/`CompressedClock`), delivery (`cli.py` composition root) — 12 pytest tests (unit + integration), all passing. Companion app (`companion-app/`): scaffolded with Vite/React (worked around a broken global npm cache — see below — and a non-interactive-shell limitation in the `npm create vite` wizard by copying the exact cached template files instead), `websocketDeviceConnection` adapter, a collapsed `LiveViewState` reducer, `Onboarding`/`LiveScreen`/`ConnectionStatusBadge`/`BatteryIndicator` components — 7 vitest tests passing.

Verified live in the browser, not just via tests: opened the app, clicked through the pairing stub, watched HR/steps update in real time, killed the simulator process and saw the app show "Disconnected," restarted the simulator and watched it reconnect automatically — with the simulator's own log confirming the bounded-buffer flush (`flushed 3 buffered readings on reconnect`) fired for real, not simulated.

Two environment snags hit and worked around, worth remembering: (1) `npm create vite@latest .` can't run interactively in a non-TTY shell and silently cancels rather than prompting — worked around by copying the cached template files directly (same output the wizard would have produced) rather than fighting the prompt; (2) the machine's global `~/.npm/_cacache` has a subtree owned by `root` (stray from a past `sudo npm install`), which breaks any `npm install` with EACCES — worked around per-command with `--cache <scratch-dir>` rather than `chown`-ing the global cache. Neither is a project-code issue; flagging here so a future session doesn't waste time rediscovering them.

Next: Milestone 2 (cloud persistence) — backend service + DB, ingestion API, app switches from direct-to-device to via-cloud.

---
*Next entries will be appended as work continues.*
