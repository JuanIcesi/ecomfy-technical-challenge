# Ecomfy Connect Backend

NestJS API for the Ecomfy Connect call distribution MVP. It includes agent
management, idempotent incoming calls, transactional routing, recoverable call
lifecycle processing, Socket.IO presence, and operational metrics.

## Setup

Copy the example environment file and install locked dependencies:

```powershell
Copy-Item .env.example .env
npm ci
npm run prisma:generate
```

For the current local setup, copy the root environment example, change
`POSTGRES_PORT` to `5433`, and start PostgreSQL from the repository root before
applying migrations:

```powershell
Copy-Item .env.example .env
# In the root .env file: POSTGRES_PORT=5433
docker compose up -d
```

If port `5432` is already used by another local PostgreSQL instance, set a
different `POSTGRES_PORT` in the root `.env` file and use the same port in the
backend `DATABASE_URL`. For example, use `5433` in both files.

Apply all versioned migrations and load the demo records:

```powershell
npm run prisma:migrate:deploy
npm run prisma:seed
```

For local schema development, create future migrations with:

```powershell
npm run prisma:migrate:dev -- --name descriptive_migration_name
```

Do not use `prisma db push` as a replacement for versioned migrations.

## Run and verify

```powershell
npm run start:dev
npm test -- --runInBand
npm run build
```

The default Jest command runs isolated unit tests with mocked Prisma clients.
The separate `test:concurrency` command described below runs lifecycle and
concurrency tests against an explicitly isolated PostgreSQL test database.

## Demo data

`npm run prisma:seed` loads explicitly fictitious demonstration records. The
seed is idempotent: campaigns and products are upserted by name, agents are
upserted by email, and their associations are replaced transactionally.

Campaigns:

- US East
- US West
- National Insurance

Products:

- Health Insurance
- Life Insurance
- Medicare

Agents:

- James Wilson
- Sarah Miller
- Michael Brown
- Emily Davis
- David Taylor
- Jessica Clark

## API

The local base URL is `http://localhost:3000`. There is no global `/api`
prefix.

### Health

```http
GET /health
```

Connected response (`200`):

```json
{
  "status": "ok",
  "database": "connected"
}
```

Disconnected response (`503`):

```json
{
  "status": "error",
  "database": "disconnected"
}
```

### Campaigns and products

```http
GET /campaigns
GET /products
```

These endpoints return their records ordered by name and expose only `id`,
`name`, `description`, and `isActive`.

### Agents

```http
GET /agents
GET /agents/:id
POST /agents
PATCH /agents/:id
PATCH /agents/:id/status
```

Create an agent:

```json
{
  "name": "James Wilson",
  "email": "james@example.com",
  "status": "AVAILABLE",
  "campaignIds": ["ef54f7d6-c1dc-446c-a129-577b2385f4e7"],
  "productIds": ["fc9645d6-83f1-42b1-8444-aec209ff0776"]
}
```

`status` is optional and defaults to `OFFLINE`. Association arrays are also
optional and may be empty.

Update scalar fields or replace associations:

```json
{
  "name": "James Wilson",
  "campaignIds": [],
  "productIds": ["fc9645d6-83f1-42b1-8444-aec209ff0776"]
}
```

Omitted association fields remain unchanged. An explicitly empty array removes
all associations of that type.

Update status:

```json
{
  "status": "BUSY"
}
```

Allowed statuses are `AVAILABLE`, `BUSY`, and `OFFLINE`.

Agent responses flatten the join tables:

```json
{
  "id": "14d12b48-50d5-4bb4-a0e4-e72f6b26f406",
  "name": "James Wilson",
  "email": "james@example.com",
  "status": "AVAILABLE",
  "isConnected": true,
  "receivedCalls": 4,
  "acceptedCalls": 1,
  "campaigns": [
    {
      "id": "ef54f7d6-c1dc-446c-a129-577b2385f4e7",
      "name": "US East"
    }
  ],
  "products": [
    {
      "id": "fc9645d6-83f1-42b1-8444-aec209ff0776",
      "name": "Health Insurance"
    }
  ],
  "createdAt": "2026-11-30T15:00:00.000Z",
  "updatedAt": "2026-11-30T15:00:00.000Z"
}
```

## Call distribution API

Create an incoming simulated provider event:

```http
POST /calls/incoming
```

```json
{
  "externalEventId": "b0d19d0e-46fa-4da5-bcd0-e8a1cdce6890",
  "externalCallId": "24cb06b4-10c5-4736-aebf-cb8592626c64",
  "originNumber": "+12025550142",
  "campaignId": "ef54f7d6-c1dc-446c-a129-577b2385f4e7",
  "productId": "fc9645d6-83f1-42b1-8444-aec209ff0776"
}
```

The first request returns `201`; a repeated event or external call returns
`200` with `duplicate: true` and the existing call. Database unique constraints,
not only a preliminary query, protect idempotency.

Available call endpoints:

```text
GET  /calls
GET  /calls/:id
GET  /calls/:id/events
POST /calls/:id/accept
POST /calls/:id/reject
POST /calls/:id/cancel
POST /calls/:id/end
GET  /agents/:id/offers
GET  /agents/:id/active-call
GET  /metrics/overview
```

Accept, reject, cancel, and end return HTTP `200`. Expected state conflicts
return `409` rather than an internal server error.

## Realtime presence

Socket.IO uses the same host and default namespace. A local demonstration client
selects an agent identity with:

```text
event: agent:join
payload: { "agentId": "uuid" }
ack: { "ok": true }
```

This selectable identity is only for local demonstration and is not
authentication. The server emits `call:offered`, `call:updated`,
`offer:updated`, `agent:updated`, and `metrics:updated`.

An agent can have several browser sessions. Presence becomes disconnected only
after the last session has been absent for `AGENT_DISCONNECT_GRACE_MS`. Presence
is in-memory for one backend instance; PostgreSQL remains the source of truth
for calls, offers, events, and assignments. After reconnecting, clients recover
state through the REST offer and active-call endpoints.

Operational status and effective availability are different. Effective
availability requires `AVAILABLE`, an active Socket.IO session, matching
campaign/product associations, and no active call.

## Concurrency guarantees

Claims lock rows in a consistent order: call first, then agent. Eligibility is
checked again inside the transaction. Assignment, agent state, accepted offer,
losing offer cancellation, and events commit together.

Incoming-call transactions use PostgreSQL `READ COMMITTED`. Atomic creation and
idempotency remain protected by the transaction and unique provider identifiers.
Claim transactions also use `READ COMMITTED`, but lock the call and agent rows
before revalidating every assignment condition. Both operations allow up to 30
seconds to acquire a Prisma transaction during a local traffic burst.

PostgreSQL partial unique indexes provide final protection:

- one `ASSIGNED` or `CONNECTED` call per winning agent;
- one `ACCEPTED` offer per call.

WebSocket notifications are emitted only after the transaction commits.

## Recovery and simulated telephony

`CallsProcessor` periodically queries PostgreSQL for expired ringing calls and
assigned calls awaiting simulated connection. It does not rely on one timer per
call, so pending work is recovered after a restart.

`MockTelephonyProvider` implements the small `TelephonyProvider` interface.
Another provider can implement the same connect, cancel, and end operations
without changing routing rules.

Relevant configuration:

```env
CALL_RING_TIMEOUT_MS=30000
SIMULATED_CONNECTION_DELAY_MS=200
AGENT_DISCONNECT_GRACE_MS=5000
```

## Tests

Unit tests:

```powershell
npm test -- --runInBand
```

PostgreSQL lifecycle and concurrency tests:

```powershell
$env:TEST_DATABASE_URL="postgresql://ecomfy:ecomfy_local_password@127.0.0.1:5433/ecomfy_phase2_test?schema=public"
npm run test:concurrency
```

The command refuses to run unless the database URL contains `test`. It cleans
only call-related records in that isolated database and never touches the
development database.

### Local performance simulation

The performance script also refuses to run unless `DATABASE_URL` contains
`performance_test`. Start a backend connected to that independent database and
then run:

```powershell
$env:DATABASE_URL="postgresql://user:password@localhost:5433/ecomfy_performance_test?schema=public"
$env:PERFORMANCE_API_URL="http://localhost:3002"
$env:PERFORMANCE_CALL_COUNT="500"
npm run test:performance
```

The script creates one active campaign, product, connected agent, and incoming
call per fixture. This isolates eligibility queries and ensures the run measures
500 assignable calls rather than mostly `NO_ANSWER` results. It sends all 500
incoming HTTP requests concurrently, records Socket.IO notifications, claims
the calls, reads persisted results through Prisma, verifies the two assignment
invariants, and finally ends active calls.

Recorded local result on PostgreSQL 17, Node.js 22, one NestJS process, and one
Docker Desktop PostgreSQL container:

| Measurement | Result |
| --- | ---: |
| Incoming calls processed | 500 / 500 |
| Successful assignments | 500 / 500 |
| Socket.IO offer notifications | 500 / 500 |
| Failed HTTP requests | 0 |
| Calls without eligible agents | 0 |
| Calls with multiple accepted offers | 0 |
| Agents with multiple active calls | 0 |
| Incoming throughput | 32.20 requests/s |
| Incoming HTTP average | 9640.13 ms |
| Incoming HTTP p50 | 10025.72 ms |
| Incoming HTTP p95 | 14811.71 ms |
| Incoming HTTP p99 | 15304.53 ms |
| Persisted assignment-time average | 13639.88 ms |
| Persisted assignment-time p50 | 13918 ms |
| Persisted assignment-time p95 | 16019 ms |
| Persisted assignment-time p99 | 27526 ms |

HTTP latency measures the complete `POST /calls/incoming` request. Assignment
time is a different persisted measurement: `assignedAt - receivedAt`. These
results describe a local stress run, not a production capacity guarantee.

## Data model

`AgentCampaign` and `AgentProduct` implement explicit many-to-many relations.
Their compound primary keys prevent duplicate associations. Reverse indexes on
`campaignId` and `productId` support future eligibility queries that start from
a campaign or product.

`Call` belongs to one campaign and product and optionally references its winning
agent. `CallOffer` persists each eligible agent notification. `CallEvent` stores
the lifecycle history, and `WebhookEvent` protects provider idempotency.

## Database verification

Both versioned migrations were applied successfully to PostgreSQL 17. The seed
remains explicit and is not executed when the backend starts.
