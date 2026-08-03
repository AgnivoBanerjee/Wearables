# Wireframes — Companion App

**Status:** Draft v1 (low-fidelity, matches lean-first build order)
**Related:** [04_Technical_PRD_Companion_App.md](./04_Technical_PRD_Companion_App.md)

Low-fidelity sketches are intentional — the goal is to lock down layout/information hierarchy before writing UI code, not to produce pixel-perfect mockups for a POC.

## 1. Onboarding / Pairing (stub)

```
┌──────────────────────────────┐
│  Pair your device             │
│                                │
│   [ ◎ Searching... ]          │
│                                │
│   Found: "sim-device-001"     │
│   [   Connect   ]             │
│                                │
└──────────────────────────────┘
```

## 2. Live / Home

```
┌──────────────────────────────┐
│  ● Connected      🔋 82%      │
│                                │
│        ❤ 74 bpm               │
│      (live, updating)         │
│                                │
│   👣 3,214 steps today         │
│                                │
│  [ View Trends ]  [ Alerts ]  │
└──────────────────────────────┘
```

## 3. Trends / History

```
┌──────────────────────────────┐
│  Trends        [Daily|Weekly] │
│                                │
│   HR  ▁▂▃▅▇▅▃▂▁▂▃▅▇▅▃▂        │
│   avg 71   resting 63  max 138│
│                                │
│   Steps ▂▃▅▇▇▅▃▂▁▁▂▅▇▇        │
│   total 8,420 today            │
└──────────────────────────────┘
```

## 4. Alerts

```
┌──────────────────────────────┐
│  Alerts                       │
│                                │
│  ⚠ HR spiked to 148 bpm       │
│     Today, 14:32               │
│                                │
│  ⚠ Device disconnected 6 min  │
│     Yesterday, 21:10           │
└──────────────────────────────┘
```

## 5. Admin / Fleet (deferred — stub only, Milestone 4+)

```
┌──────────────────────────────┐
│  Devices                      │
│  sim-device-001   ● online    │
│  (single device for POC)      │
└──────────────────────────────┘
```

## Notes

- All four core screens (Onboarding, Live, Trends, Alerts) are needed for Milestone 1–3; Admin is deferred.
- ~~No visual design system yet — spacing/typography decisions deferred to implementation~~ **Implemented 2026-07-24**: a real visual identity now exists for the two built screens (Onboarding, Live) — dark-first "modern fitness-tech" direction (per-metric accent colors, a pulse ring around the HR value that beats in the actual live BPM, a live HR sparkline). Originally built in the web app's `index.css`/`delivery/`, then ported to `companion-app-native/src/delivery/` using RN primitives once the web app was superseded — no changes to `domain/`, `application/`, or the prop contracts here either time. See the journey log for the full rationale; Trends/Alerts/Admin stay deferred (M4+/Flex) and untouched.
