# Milestone Plan — Smart Wearables Platform (POC)

**Status:** v2 — reconciled against the real assignment brief ("Build a Connected Wearable Platform"), received 2026-07-16. Durations are relative estimates, not calendar-committed.

Each milestone ends in something that can be demoed live — no milestone depends on a later one to "make sense."

**Note, 2026-07-31:** M1–M3 below were built against a mocked chain (`firmware-simulator/`, a Python stand-in device; `companion-app/`, a web app) — the fast-iteration path while the real hardware was still being built. A later interviewer-driven pivot built and hardware-verified a real replacement (`firmware-esp32/`, `companion-app-native/`); once that was fully working, the mocked chain was removed entirely rather than kept alongside it. The milestone descriptions below are left as originally written — genuine project history, not rewritten after the fact — see `docs/00_Journey_Log.md` for the full pivot and removal.

| # | Milestone | Goal | Key deliverables | Demo criteria | Est. duration | Status |
|---|---|---|---|---|---|---|
| M1 | Walking skeleton | Prove the core data path device → app works | Firmware simulator (HR + steps); web app Live screen | Open the app, watch live HR/steps update from the simulator in real time | 3–4 days | **Done** |
| M2 | Cloud persistence | Data survives beyond a single session | Backend service + DB; ingestion API; app switches from direct-to-device to via-cloud | Close the app, reopen it (or use a second browser) — data is still there; refresh doesn't lose history | 2–3 days | **Done** |
| M3 | BLE protocol + SDK | Turn the cosmetic "GATT-shaped JSON" into a real, specified BLE protocol, and extract a standalone SDK that abstracts it — both explicit, heavily-weighted deliverables in the real brief that the original plan under-scoped | GATT profile (services/characteristics, binary encoding, MTU framing) — see [12_Technical_PRD_SDK.md](./12_Technical_PRD_SDK.md); SDK package (`sdk/`) wrapping a mock transport behind a transport-agnostic public API; companion app retargeted to consume the SDK instead of talking to the WebSocket directly | Show the SDK's public API in isolation (a script or REPL calling `connect`/`on('heartRate', ...)` with no app UI involved), then show the companion app unchanged from the outside but now running on top of it | 2–3 days | **Done** |
| M4 | Analytics & trends | Derived insight, not just raw numbers | Daily aggregate job; Trends screen; threshold alert rule + Alerts screen | Show a multi-day trend chart (using time-compressed playback) and trigger a real alert live | 3–4 sessions | **Flex** — not in the brief's core ask, attempt only if ahead of schedule |
| M5 | Multi-user + admin stub | Platform shape beyond a single demo user | Second demo user/device; minimal admin/fleet view; basic auth hardening | Switch between two users' data; show the admin view listing both devices | 2 sessions | **Flex** — same as M4 |
| M6 (stretch) | Realism upgrades | Swap in more realistic components where time allows | Sleep metric, SpO2, a real BLE central/peripheral stack (e.g. BlueZ or a BLE emulator) behind the SDK's transport port, and/or an embedded emulator (Zephyr/QEMU) for firmware | Same demo as M1–M5, but with a visibly upgraded component swapped in transparently | Time-boxed to whatever remains | Planned |

**Re-reading the brief's actual "should include" list** — firmware architecture, wearable simulator, BLE protocol, SDK, simple mobile app — cloud persistence (M2, already done, keep it, it's a genuine strength for "system architecture"/"scalability") and analytics/multi-user (M4/M5) were both self-defined additions, not requirements. Given the 2-hours/day constraint below, M4/M5 are downgraded to flex: valuable for "completeness" if there's time left over, but not worth risking the promised date over.

## Timeline at 2 hours/day (committed path)

Reworked 2026-07-16 once the constraint became explicit: 2 hours/day, and Claude Code writing code fast doesn't shrink the time Agnivo needs to direct it, verify it live, and — separately — actually understand it well enough to defend in an interview. One session below = one ~2-hour day.

**Core, must-ship path — status as of 2026-07-24:**

| Day | Session | Focus | Status |
|---|---|---|---|
| 1 | M3.1 | Finalize GATT profile implementation details with Claude Code; retrofit the firmware-simulator adapter (binary encode/decode, mock-BLE sink replacing the raw WebSocket one) | **Done** |
| 2 | M3.2 | Build the `sdk/` package — protocol/transport/client layers + unit tests | **Done** |
| 3 | M3.3 | Retarget the companion app onto the SDK; wire up; fix integration issues | **Done** |
| 4 | M3.4 | Verify M3's demo criteria live (SDK standalone, app unchanged); debug buffer — M1 and M2 both surfaced real bugs at this exact step, expect the same here | **Done** — a real bug was found and fixed the same way (a non-first client never learning it was connected; see journey log 2026-07-23) |
| 5 | M3.5 | Deep-understanding pass: read the actual protocol codec / SDK facade / transport adapter code line by line; write a milestone-explained narrative doc (later removed along with the mocked chain it walked through — see 2026-07-31 note above) | **Done** |
| 6–7 | Design doc | Consolidate architecture decisions, trade-offs, assumptions, memory/power, future improvements into one cohesive design document — the brief asks for this as a single deliverable, not a folder of them; then review/personalize it so it reads as Agnivo's own understanding, not unread AI output | **Done** — `docs/14_System_Design_Document.html`; a same-day SDK architecture correction and a full companion-app visual redesign ("Pulse") also landed since, both documented in the journey log |
| 8–10 | System review | Re-read everything end to end in one sitting; self-quiz on the hardest likely questions (why clean architecture, why these specific BLE choices, what's simulated vs. real and why, what would change at real scale, the biggest trade-off worth defending); a second pass on whatever felt shaky | **Not started** — the actual next step |
| 11–12 | Demo video | Script the walkthrough (informed by the fresh understanding from days 8–10), record, light edit, keep a raw take as backup | **Not started** |

Core total: **12 sessions.**

**Buffer:** +5 sessions (~40%) on top of the core estimate — justified by M1/M2 both surfacing real, unplanned bugs during manual verification, and "explain this confidently" reliably taking longer than "build this." **17 sessions committed**, starting 2026-07-17:

- Every day, no days off: **~2.5 weeks — done by 2026-08-02.**
- Weekdays only: **~3.5 weeks — done by around 2026-08-10.**

Recommend promising the employer the more conservative of the two, or padding a few more days on top — under-promising here costs nothing; missing a promised date costs a lot more.

**Flex (only attempt if ahead of the 17-session plan, not part of the promised date):** M4 (3–4 sessions) → M5 (2 sessions) → M6, whatever's left. If the core path is on track by day 12, there's room; if not, ship the core and stop.

## Why M3 was inserted here

The self-defined plan (written before the real brief arrived) filed "real BLE-shaped transport" under a stretch goal (old M5) and never scoped an SDK component at all. The actual brief bolds "BLE communication protocol" as a required deliverable and lists both "BLE protocol design" and "SDK quality and developer experience" as primary evaluation criteria — too central to leave for later. M3 is inserted right after M2 (before analytics) for that reason, confirmed with Agnivo rather than assumed. It's a retrofit of the M1/M2 transport, not new surface area: `ReadingsSink` (firmware) and `DeviceConnection` (app) were built as ports specifically so this swap would be a new adapter + a new package, not a rewrite.

## Also newly required by the real brief (not tied to one milestone)

- **Memory and power considerations** in the design doc — a firmware-facing concern the brief calls out explicitly.
- **A short demo video** as a final deliverable, once M4/M5 (or however far the timeline allows) are done — record last, covering the full stack, not per-milestone.

## Sequencing rationale

M1 → M2 → M3 → M4 → M5 is a strict dependency chain — each milestone's backend/app changes build on the previous one. M6 is explicitly a grab-bag of independent upgrades (pick whichever is most valuable to demo, not all of them) rather than a single deliverable.

## What "demoable" means here

At every milestone, a reviewer should be able to watch something happen live (a number update, a chart render, an alert fire) rather than being told "this would work if we had more time." If a milestone can't clear that bar, it's not done.

## After M1–M5/M6: development

Implementation is done with Claude Code, milestone by milestone, using this plan and the technical PRDs as the spec. A commit (and a tag, `milestone-N`) at the end of each milestone, per the standing git rule in `CLAUDE.md`.
