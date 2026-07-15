# Technical PRD — Backend / Cloud Platform

**Status:** Draft v1
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

Ingest, persist, and serve wearable data; compute derived analytics; hold the (minimal) auth and device/user metadata. This is the one layer built "for real" from the start, per the architecture doc, since it's cloud-hosted regardless of whether the device is simulated.

## 2. v1 approach (lean)

- **Stack:** single lightweight service (FastAPI or Express), Postgres (SQLite acceptable for pure local demo) — no managed IoT broker, no MQTT, plain REST ingestion.
- **Deployment:** one container, deployable to any cheap host (Fly.io/Render/a single EC2 instance) — not a microservices split.
- **Auth:** a single demo user + device with a static bearer token. No OAuth flow, no multi-tenant isolation logic yet.

## 3. Data model (minimal)

- `devices`: id, owner_user_id, name, status, last_seen
- `users`: id, name, email (demo user only for v1)
- `readings`: id, device_id, characteristic (heart_rate/step_count/battery/status), value, ts
- `daily_aggregates`: device_id, date, avg_hr, resting_hr, max_hr, total_steps, sleep_minutes (nullable until sleep is added)
- `alerts`: id, device_id, type, message, ts, acknowledged

## 4. APIs

- `POST /ingest` — app pushes a batch of readings (device+user token auth).
- `GET /readings?from=&to=` — raw readings for a window (used sparingly; trends should hit aggregates instead).
- `GET /aggregates?range=daily|weekly` — precomputed trend data for the app's Trends screen.
- `GET /alerts` — recent alerts for the Alerts screen.
- `POST /auth/login` — trivial token issuance for the single demo user (stand-in for real auth).

## 5. Analytics job

- Scheduled (cron) or triggered-on-ingest function that recomputes `daily_aggregates` for the affected device/day, and evaluates simple threshold rules (e.g., HR > 140 bpm sustained > 30s → alert). Rule-based only for v1 — no ML.

## 6. Non-functional requirements

- All endpoints require the bearer token (even though it's a single demo user) — so the auth *shape* is realistic even though the auth *strength* is minimal.
- Data written with TLS in transit; at-rest encryption via whatever the hosting provider provides by default (not a custom encryption layer for v1).
- Basic input validation on ingest (reject out-of-range values, malformed timestamps) — real device data is noisy, and this is worth demonstrating even in a POC.

## 7. Upgrade path (only if time permits)

Managed IoT broker (MQTT via AWS IoT Core) for ingestion instead of plain REST; time-series database (Timestream/InfluxDB) for `readings` instead of a relational table; real multi-user auth (Cognito/Auth0); device provisioning flow; move analytics to a stream-processing job instead of scheduled batch.

## 8. Out of scope (v1)

Multi-tenant data isolation beyond a single demo user, managed IoT broker, time-series-optimized storage, ML scoring, HIPAA-grade audit logging.
