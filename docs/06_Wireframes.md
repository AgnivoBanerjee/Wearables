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
- No visual design system yet — spacing/typography decisions deferred to implementation, since low effort/high iteration speed is the priority per the build-order principle.
