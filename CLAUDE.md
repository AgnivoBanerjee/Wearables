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
4. **Diagram every module.** New modules/sub-modules get a block/data-flow diagram added to `docs/09_Block_Diagrams.html`, matching the existing style.
5. Never run `docker compose up` for app code, only for infra (Postgres) — see root `README.md` "Should you use Docker?" section. Backend defaults to SQLite until Milestone 4.
6. **Write a narrative explanation doc per milestone.** `docs/10_Milestone_1_Explained.html`, `docs/11_Milestone_2_Explained.html`, etc. — system → component → internals, with Mermaid diagrams and a manual demo script, distinct from the architecture/PRD docs. Written once a milestone is verified working, alongside the journey-log entry.
7. **Git: commit and tag at the end of each milestone.** One commit (or more, if it reads better broken up) covering the milestone's work, tagged `milestone-N`. Repo was `git init`'d mid-M2 after discovering it had never actually been initialized — see journey log entry "Git tracking finally initialized."

## Current status

The real assignment brief arrived 2026-07-16 ("Build a Connected Wearable Platform") and the plan was reconciled against it — see the journey log entry "Real assignment brief received" and `docs/01_Architecture_Overview.md` §7 for what changed. Two things were under-scoped and became core: a genuinely specified **BLE protocol** (GATT profile, binary encoding, MTU framing — `docs/03_...` §4) and a standalone **SDK** that abstracts it (`docs/12_Technical_PRD_SDK.md`) — both heavily-weighted evaluation criteria the self-defined plan had filed as a stretch goal or missed entirely. Milestones were renumbered: **M3 became "BLE protocol + SDK,"** inserted before analytics (now M4) — see `docs/07_Milestone_Plan.md` v2.

**M1, M2, and M3 (all of M3.1/M3.2/M3.3) are done, demoed, and committed.** All components implemented and tested: `firmware-simulator/` (33 pytest), `sdk/` (23 vitest), `companion-app/` (12 vitest), `backend/` (14 pytest). Git tags `milestone-1`/`milestone-2`/`milestone-3` mark all three landed states. The single consolidated system design document the brief asks for exists at `docs/14_System_Design_Document.html` (also published as a Claude Artifact) — covers architecture, clean-architecture rationale, the SDK, decision log, and per-feature data-flow diagrams. `docs/` is HTML-only for anything with diagrams now — the `.md` sources for `09`/`10`/`11`/`13`/`14` were removed once their `.html` counterparts were verified, so there's one canonical file per doc instead of two to keep in sync.

Several things landed after M3 proper, none tied to a milestone number:
- **A same-day architecture fix in the SDK** (2026-07-24): `protocol.js` (wire encode/decode) was misclassified as `domain/` — the same job `gatt_codec.py` does as an `adapters/` file in firmware. Fixed by adding `domain/models.js` (reading-shape factories, mirroring firmware's `domain/models.py`) and moving byte-packing to `adapters/protocol.js`; that surfaced a second issue (`WearableClient` importing the newly-adapters `protocol.js` directly), fixed by pushing all wire-format translation into `MockTransport.js` — the `Transport` port now exchanges decoded readings and `ControlCommand`s, never raw bytes. See `docs/09_Block_Diagrams.html` §8.
- **A full visual redesign of the companion app** ("Pulse," 2026-07-24) — dark-first "modern fitness-tech" identity, per-metric accent colors, a live HR sparkline, a pulse ring that beats in the device's actual real-time BPM. Confined entirely to `companion-app/src/index.css` and `delivery/` — no domain/application changes.
- **A live demo control panel** (`companion-app/demo-control.html`, 2026-07-24 to 26) — lets the demo run on a call without a visible terminal: the real running app embedded as a same-origin iframe styled as a phone, next to an "Operator Console" with Activity buttons (Workout/Rest/Sleep) that send a genuine new Control Point command (`SetActivityModeCommand`, opcode `0x04`, mirroring the existing three), plus a purely decorative animated "wearer" figure that mirrors the active mode. No new process — served by the same Vite dev server already started by `scripts/run_demo.sh`.
- **Onboarding + Live screen redesign** (2026-07-27) — a full-bleed device-photo hero on Onboarding, with the palette (ice-blue, copper) pulled from the photo itself and unified into the Live screen's accent colors, replacing the earlier independent red/teal pair.
- **Docs consolidated to HTML-only** (2026-07-26) — dropped the now-redundant `.md` sources for the five diagram-bearing docs (09/10/11/13/14) once their `.html` counterparts were verified; one canonical file per doc.

Next up: the remaining path in `docs/07_Milestone_Plan.md` is a **system-review pass** (self-quiz on the hardest likely interview questions) and the **demo video** — M4 (analytics/trends) and M5 (multi-user/admin) stay Flex, attempt only if there's time left over.

To run the full demo: `./scripts/run_demo.sh` (all three services), then either use the app directly at `http://localhost:5173` or open `companion-app/demo-control.html` for the operator-console version — see `docs/13_Milestone_3_Explained.html` §7 for the manual per-terminal version and the SDK's standalone demo command.

Repo layout and prerequisites: see root `README.md`.
