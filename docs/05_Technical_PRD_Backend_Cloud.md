# Technical PRD — Backend / Cloud Platform

**Status:** Built & demoed (M1–M3). Sections marked **M4/Flex** below are PRD scope, not yet built — see `07_Milestone_Plan.md`.
**Related:** [01_Architecture_Overview.md](./01_Architecture_Overview.md), [02_PRD_Master.md](./02_PRD_Master.md)

## 1. Purpose

Ingest, persist, and serve wearable data; compute derived analytics; hold the (minimal) auth and device/user metadata. This is the one layer built "for real" from the start, per the architecture doc, since it's cloud-hosted regardless of whether the device is simulated.

## 2. v1 approach (lean) — as built

- **Stack:** single lightweight service, FastAPI (as built). SQLite by default, zero install; Postgres via a `DATABASE_URL` swap when wanted — no code change, the adapter-swap story `08_Engineering_Principles_Clean_Architecture.md` describes. No managed IoT broker, no MQTT, plain REST ingestion.
- **Deployment:** one container, deployable to any cheap host (Fly.io/Render/a single EC2 instance) — not a microservices split.
- **Auth:** a single demo user + device with a static bearer token (set via config, not issued by an endpoint — see §4). No OAuth flow, no multi-tenant isolation logic yet.

## 3. Data model

Built: `devices` (id, status, last_seen), `readings` (id, device_id, characteristic, value, ts). **M4/Flex, not built:**

- `daily_aggregates`: device_id, date, avg_hr, resting_hr, max_hr, total_steps, sleep_minutes (nullable until sleep is added)
- `alerts`: id, device_id, type, message, ts, acknowledged
- `users`: id, name, email — M5/Flex (multi-user), not the M1–M3 single-demo-user model

## 4. APIs

Built: `POST /ingest` (app pushes a batch of readings, bearer-token auth), `GET /readings?characteristic=&limit=` (latest-per-characteristic, used for hydration-on-load — see `docs/14_System_Design_Document.html` §7.5).

**M4/Flex, not built** — would serve the deferred Trends/Alerts screens (`docs/06_Wireframes.md`), not the actual Onboarding/Live screens that exist today: `GET /aggregates?range=daily|weekly`, `GET /alerts`, `POST /auth/login` (real token issuance — the current token is a fixed config value, not endpoint-issued).

## 5. Analytics job — M4/Flex, not built

Scheduled (cron) or triggered-on-ingest function that would recompute `daily_aggregates` for the affected device/day, and evaluate simple threshold rules (e.g., HR > 140 bpm sustained > 30s → alert). Rule-based only, no ML — same reasoning as everywhere else in this project (lean-first).

## 6. Non-functional requirements

- All endpoints require the bearer token (even though it's a single demo user) — so the auth *shape* is realistic even though the auth *strength* is minimal.
- Data written with TLS in transit; at-rest encryption via whatever the hosting provider provides by default (not a custom encryption layer for v1).
- Basic input validation on ingest (reject out-of-range values, malformed timestamps) — real device data is noisy, and this is worth demonstrating even in a POC.

## 7. Upgrade path (only if time permits)

Managed IoT broker (MQTT via AWS IoT Core) for ingestion instead of plain REST; time-series database (Timestream/InfluxDB) for `readings` instead of a relational table; real multi-user auth (Cognito/Auth0); device provisioning flow; move analytics to a stream-processing job instead of scheduled batch.

## 8. Out of scope (v1)

Multi-tenant data isolation beyond a single demo user, managed IoT broker, time-series-optimized storage, ML scoring, HIPAA-grade audit logging.
