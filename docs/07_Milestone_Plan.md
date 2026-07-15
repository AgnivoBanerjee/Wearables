# Milestone Plan — Smart Wearables Platform (POC)

**Status:** Draft v1 — durations are relative estimates, not calendar-committed. Reconcile against the company's actual deadline once the assignment brief arrives.

Each milestone ends in something that can be demoed live — no milestone depends on a later one to "make sense."

| # | Milestone | Goal | Key deliverables | Demo criteria | Est. duration |
|---|---|---|---|---|---|
| M1 | Walking skeleton | Prove the core data path device → app works | Firmware simulator (HR + steps, WebSocket contract); web app Live screen | Open the app, watch live HR/steps update from the simulator in real time | 3–4 days |
| M2 | Cloud persistence | Data survives beyond a single session | Backend service + DB; ingestion API; app switches from direct-to-device to via-cloud | Close the app, reopen it (or use a second browser) — data is still there; refresh doesn't lose history | 2–3 days |
| M3 | Analytics & trends | Derived insight, not just raw numbers | Daily aggregate job; Trends screen; threshold alert rule + Alerts screen | Show a multi-day trend chart (using time-compressed playback) and trigger a real alert live | 2–3 days |
| M4 | Multi-user + admin stub | Platform shape beyond a single demo user | Second demo user/device; minimal admin/fleet view; basic auth hardening | Switch between two users' data; show the admin view listing both devices | 2 days |
| M5 (stretch) | Realism upgrades | Swap in more realistic components where time allows | Sleep metric, SpO2, real BLE-shaped transport, and/or embedded emulator for firmware | Same demo as M1–M4, but with a visibly upgraded component swapped in transparently | Time-boxed to whatever remains |

## Sequencing rationale

M1 before M2 before M3 before M4 is a strict dependency chain — each milestone's backend/app changes build on the previous one. M5 is explicitly a grab-bag of independent upgrades (pick whichever is most valuable to demo, not all of them) rather than a single deliverable.

## What "demoable" means here

At every milestone, a reviewer should be able to watch something happen live (a number update, a chart render, an alert fire) rather than being told "this would work if we had more time." If a milestone can't clear that bar, it's not done.

## After M1–M4/M5: development

Implementation is done with Claude Code, milestone by milestone, using this plan and the technical PRDs as the spec. Suggest a git branch (or at minimum a tagged commit) per milestone, so each demoable state is preserved and reviewable independently.
