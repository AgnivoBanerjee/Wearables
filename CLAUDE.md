# Wearables POC — Project Memory

One-liner: simulated fitness wearable → companion web app → cloud backend → analytics, built in demoable milestones, for a job-interview POC.

Read in this order before doing any work:
1. `docs/01_Architecture_Overview.md` — layered architecture + the lean-v1-then-upgrade decisions (§6-7)
2. `docs/07_Milestone_Plan.md` — current milestone, demo criteria, sequencing (strict dependency chain M1→M4, M5 is a stretch grab-bag)
3. `docs/08_Engineering_Principles_Clean_Architecture.md` — mandatory architecture rules, with a worked example
4. `docs/00_Journey_Log.md` — full project history; read before starting, append to before finishing

## Standing rules (confirmed by Agnivo — non-negotiable)

1. **Clean/hexagonal architecture, every component.** `domain/` → `application/` → `adapters/` → `delivery/`, dependencies point inward. A module is not done if `domain/` imports anything from `adapters/` or a framework, or if `application/` imports a concrete adapter class instead of a port interface. See `docs/08_...` for the full rule and a worked example (the high-HR-alert feature).
2. **Keep `docs/00_Journey_Log.md` current without being asked.** Append an entry after every meaningful step — a decision, a milestone landing, a setback. This is a standing expectation, not a one-time request.
3. **Lean-first build order.** At every layer, default to the cheapest option that's still genuinely demoable; only upgrade to something more realistic if time permits. The lean-vs-upgrade table is in `docs/01_Architecture_Overview.md` §6 — check it before introducing a new dependency or service instead of re-deciding from scratch.
4. **Diagram every module.** New modules/sub-modules get a block/data-flow diagram added to `docs/09_Block_Diagrams.md`, matching the existing style.
5. Never run `docker compose up` for app code, only for infra (Postgres) — see root `README.md` "Should you use Docker?" section. Backend defaults to SQLite until Milestone 4.

## Current status

Milestone 1 (walking skeleton) landed and demoed as of 2026-07-16 — see journey log for details. `firmware-simulator/` and `companion-app/` are both fully implemented and tested (12 pytest + 7 vitest, all green). `backend/` is still just the empty scaffold — that's Milestone 2.

To run the M1 demo: `cd firmware-simulator && source .venv/bin/activate && python -m delivery.cli` in one terminal, `cd companion-app && npm run dev` in another, then open the app and click Connect.

Next up: Milestone 2 (cloud persistence).

Repo layout and prerequisites: see root `README.md`.
