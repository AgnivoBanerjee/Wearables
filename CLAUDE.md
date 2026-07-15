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
6. **Write a narrative explanation doc per milestone.** `docs/10_Milestone_1_Explained.md`, `docs/11_Milestone_2_Explained.md`, etc. — system → component → internals, with Mermaid diagrams and a manual demo script, distinct from the architecture/PRD docs. Written once a milestone is verified working, alongside the journey-log entry.
7. **Git: commit and tag at the end of each milestone.** One commit (or more, if it reads better broken up) covering the milestone's work, tagged `milestone-N`. Repo was `git init`'d mid-M2 after discovering it had never actually been initialized — see journey log entry "Git tracking finally initialized."

## Current status

Milestone 2 (cloud persistence) landed and demoed as of 2026-07-16 — see journey log and `docs/11_Milestone_2_Explained.md` for details. All three components now implemented and tested: `firmware-simulator/` (12 pytest), `backend/` (14 pytest), `companion-app/` (12 vitest). Git is tracked (`git init` happened mid-M2); tags `milestone-1` and `milestone-2` mark each landed state.

To run the full M1+M2 demo: see `docs/11_Milestone_2_Explained.md` §7 (three terminals — simulator, backend, app — plus the browser steps, including the persistence-proof scenario).

Next up: Milestone 3 (analytics & trends) — daily aggregate job, Trends screen, threshold alert rule + Alerts screen.

Repo layout and prerequisites: see root `README.md`.
