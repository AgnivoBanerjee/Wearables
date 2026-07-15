# Companion App

Scaffolded with Vite (`npm create vite@latest . -- --template react`), following clean architecture per [`../docs/08_Engineering_Principles_Clean_Architecture.md`](../docs/08_Engineering_Principles_Clean_Architecture.md):

```
src/
├── adapters/     # DeviceConnection (WebSocket-to-simulator), BackendClient (REST)
├── state/        # view-state / application logic (domain+application collapsed — see docs/08 §3)
└── components/   # Live, Trends, Alerts, Onboarding screens — delivery layer, dumb UI only
```

## Running (Milestone 1)

```bash
npm install
cp .env.example .env   # defaults to ws://localhost:8765, matching the simulator's default port
npm run dev
```

Requires the firmware simulator running (`cd ../firmware-simulator && python -m delivery.cli`) for the Live screen to have data to show.

## Testing

```bash
npx vitest run
```

See [`../docs/04_Technical_PRD_Companion_App.md`](../docs/04_Technical_PRD_Companion_App.md) for the screen-by-screen spec.
