# Companion App

Scaffolded with Vite (`npm create vite@latest . -- --template react`), following clean architecture per [`../docs/08_Engineering_Principles_Clean_Architecture.md`](../docs/08_Engineering_Principles_Clean_Architecture.md):

```
src/
├── domain/       # liveViewState (reducer + business rules), readingBatcher — pure, no I/O
├── application/  # ports.js (DeviceConnection, BackendClient), useLiveView (use-case hook);
│                 # imports domain/ directly, never a concrete adapters/ module
├── adapters/     # WebSocketDeviceConnection, BackendClient — concrete port implementations
└── delivery/     # App.jsx (composition root: reads env, builds adapters, injects), screens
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
