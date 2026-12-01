# Ecomfy Connect

Ecomfy Connect is a full-stack operations console for distributing incoming insurance leads to eligible agents in real time. It was built as the Ecomfy technical challenge with an emphasis on correctness, maintainability, observable state, and a clear demonstration workflow.

## Problem and objective

Insurance operations need to route each incoming prospect to agents who are available, connected, and qualified for the relevant campaign and product. Competing agents may respond at nearly the same time, provider webhooks may be delivered more than once, and clients may temporarily disconnect.

The solution provides a transactional backend and a responsive frontend that:

- manage agents, campaigns, products, associations, status, and presence;
- simulate idempotent incoming-call webhooks;
- offer a call to every eligible connected agent;
- accept exactly one winner under concurrent claims;
- reject, cancel, expire, connect, and complete calls;
- synchronize workspaces through Socket.IO;
- recover pending offers and active calls through REST;
- expose lifecycle history and operational metrics.

## Technology

| Area | Stack |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Lucide React |
| Realtime client | Socket.IO Client 4 |
| Backend | NestJS 11, TypeScript, Socket.IO |
| Data | PostgreSQL 17, Prisma 6 |
| Tests | Jest, Vitest, Testing Library |
| Local infrastructure | Docker Compose |

## Architecture

```mermaid
flowchart LR
    Browser[React operations console]
    API[NestJS REST API]
    Gateway[Socket.IO gateway]
    Routing[Transactional routing engine]
    Worker[Lifecycle processor]
    DB[(PostgreSQL 17)]

    Browser -->|agents, calls, actions, metrics| API
    Browser <-->|offers and state events| Gateway
    API --> Routing
    Routing --> DB
    Routing --> Gateway
    Worker --> DB
    Worker --> Gateway
```

PostgreSQL is the source of truth for calls, offers, assignments, events, and idempotency. Socket.IO transports notifications; clients recover authoritative state through REST after reconnecting.

## Repository structure

```text
.
├── backend/       NestJS API, Prisma schema, migrations, seed, and backend tests
├── frontend/      React application, UI services, Socket.IO client, and frontend tests
├── docs/          Challenge documentation and research deliverables
└── compose.yaml   Local PostgreSQL 17 service
```

Detailed references:

- [Backend documentation](backend/README.md)
- [Frontend documentation](frontend/README.md)

## Prerequisites

- Node.js 20.19 or newer; Node.js 22 LTS is recommended.
- npm 10 or newer.
- Docker Desktop or another Docker environment with Compose.
- Git.

## Installation from scratch

The following commands use PowerShell and start at the repository root.

### 1. Create local environment files

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The examples contain local-only credentials. Do not commit the generated `.env` files.

### 2. Configure environment variables

Root `.env`, used by Docker Compose:

```env
POSTGRES_DB=ecomfy
POSTGRES_USER=ecomfy
POSTGRES_PASSWORD=ecomfy_local_password
POSTGRES_PORT=5433
```

`backend/.env`:

```env
DATABASE_URL="postgresql://ecomfy:ecomfy_local_password@localhost:5433/ecomfy?schema=public"
PORT=3000
FRONTEND_URL=http://localhost:5173
CALL_RING_TIMEOUT_MS=30000
SIMULATED_CONNECTION_DELAY_MS=200
AGENT_DISCONNECT_GRACE_MS=5000
```

`frontend/.env`:

```env
VITE_API_URL=http://localhost:3000
```

The root PostgreSQL port and the port inside `DATABASE_URL` must match.

### 3. Install dependencies

```powershell
Set-Location backend
npm ci
npm run prisma:generate

Set-Location ../frontend
npm ci

Set-Location ..
```

### 4. Start PostgreSQL

```powershell
docker compose up -d
docker compose ps
```

Compose maps the configurable host port to PostgreSQL's container port `5432`.

If the host port `5432` is already occupied by a local PostgreSQL installation, use `POSTGRES_PORT=5433` in the root `.env` and use `5433` in `backend/.env`. There is no need to stop the existing database.

### 5. Apply migrations and seed

```powershell
Set-Location backend
npm run prisma:migrate:deploy
npm run prisma:seed
```

The idempotent seed creates three campaigns, three products, six fictitious agents, and their associations. It is explicit and is not executed automatically when NestJS starts.

### 6. Start the backend

In a dedicated terminal:

```powershell
Set-Location backend
npm run start:dev
```

Verify:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

### 7. Start the frontend

In another terminal:

```powershell
Set-Location frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Default ports

| Service | Default host port | Notes |
| --- | ---: | --- |
| Frontend | 5173 | Vite development server |
| Backend | 3000 | REST and Socket.IO default namespace |
| PostgreSQL | 5432 | Configurable through `POSTGRES_PORT`; `5433` is recommended when 5432 is occupied |

For an isolated integration environment, the backend can use another port without changing committed defaults:

```powershell
$env:VITE_API_URL="http://localhost:3001"
npm run dev
```

## Tests and validation

Backend:

```powershell
Set-Location backend
npm test -- --runInBand
npm run build
```

Frontend:

```powershell
Set-Location frontend
npm run lint
npm run test
npm run build
```

Backend concurrency tests require a separate PostgreSQL database whose name contains `test`. They intentionally refuse non-test URLs:

```powershell
Set-Location backend
$env:TEST_DATABASE_URL="postgresql://ecomfy:ecomfy_local_password@127.0.0.1:5433/ecomfy_integration_test?schema=public"
npm run test:concurrency
```

See [backend/README.md](backend/README.md) for isolation and lifecycle details. Frontend tests use mocked service boundaries and must not be described as end-to-end or concurrency tests.

Latest verified automated results:

- Backend unit tests: **15/15 passed**.
- PostgreSQL concurrency and lifecycle tests: **18/18 passed**.
- Frontend tests: **28/28 passed**.

## How call distribution works

1. The simulator sends a provider-style webhook with an external event ID, external call ID, origin number, campaign, and product.
2. The backend validates the campaign and product and finds agents who are:
   - operationally `AVAILABLE`;
   - connected through an acknowledged Socket.IO session;
   - associated with the selected campaign and product;
   - free of another active call.
3. One persisted offer is created for every eligible agent and emitted as `call:offered`.
4. Accept and reject actions use REST. The backend rechecks the call, offer, agent, eligibility, and expiration inside the transaction.
5. A successful claim assigns one winner, makes that agent busy, accepts its offer, cancels losing offers, and records events atomically.
6. The lifecycle processor connects simulated calls, expires unanswered calls, and recovers pending work after a backend restart.

## Preventing double assignment

Acceptance locks the call row first and then the agent row in a consistent order. Eligibility is checked again inside the transaction, so a stale notification cannot authorize a claim.

PostgreSQL provides final enforcement with partial unique indexes:

- at most one `ACCEPTED` offer per call;
- at most one `ASSIGNED` or `CONNECTED` call per winning agent.

The winner, agent status, offer states, and lifecycle events commit together. Competing or late requests receive HTTP `409 Conflict`.

## Idempotency

The simulator generates `externalEventId` and `externalCallId` with `crypto.randomUUID()` and retains the exact payload when retrying a lost response. The backend stores provider webhook events and protects both external identifiers with database uniqueness.

The first valid webhook returns HTTP `201`. Repeating it returns HTTP `200`, `duplicate: true`, and the original call instead of creating a second call.

## Realtime communication and recovery

Each Agent Workspace identifies itself with:

```text
event: agent:join
payload: { "agentId": "uuid" }
acknowledgement: { "ok": true }
```

The backend emits:

- `call:offered`
- `call:updated`
- `offer:updated`
- `agent:updated`
- `metrics:updated`

Multiple browser tabs may represent the same agent. Presence is removed only after the last session disconnects and the grace period expires. On reconnect, the frontend joins again and reloads pending offers, the active call, and agent state. Presence is currently held in memory for one backend instance.

## Demonstration with two agents

The seed associates James Wilson and Jessica Clark with **US East** and **Health Insurance**.

1. Open Agent Workspace in two independent browser tabs.
2. Select James Wilson in the first tab and Jessica Clark in the second.
3. Set both to `AVAILABLE` and confirm **Agent present** and **Session identified**.
4. Open Call Simulator in a third tab.
5. Select **US East** and **Health Insurance**, then simulate an incoming call.
6. Confirm both workspaces display a pending offer.
7. Accept from one agent.
8. Confirm a single winner and that the other offer disappears automatically.
9. End the active call from the winning workspace.
10. Open Call Details to inspect the event timeline and return to Overview to inspect updated metrics.
11. Use **Resend same webhook** to demonstrate idempotency.

## Known limitations

- Agent selection is a demonstration identity, not authentication or authorization.
- Telephony is simulated behind a provider interface; no external carrier is connected.
- Socket.IO presence is in memory and currently assumes one backend instance.
- There is no queue, Redis adapter, rate limiting, or production observability stack.
- Call metrics are operational summaries, not historical analytics or performance benchmarks.
- The final eligible-agent distribution scenarios must be revalidated whenever the isolated integration backend changes.

## Performance validation

The backend benchmark was executed locally with one NestJS instance, PostgreSQL 17, 500 connected agents, and one exclusive campaign/product combination per generated call. Competition between several agents for the same call was validated separately and is not represented by this benchmark.

Correctness results:

| Result | Observed value |
| --- | ---: |
| Concurrent calls submitted | 500 |
| Calls processed | 500/500 |
| Successful HTTP requests | 500 |
| Failed HTTP requests | 0 |
| Successful assignments | 500/500 |
| Socket.IO notifications | 500/500 |
| Duplicate winners | 0 |
| Agents with two active calls | 0 |

Timing results:

| Measurement | Observed value |
| --- | ---: |
| Throughput | 32.20 requests/second |
| Average HTTP latency | 9,640.13 ms |
| HTTP p50 | 10,025.72 ms |
| HTTP p95 | 14,811.71 ms |
| HTTP p99 | 15,304.53 ms |
| Average assignment time | 13,639.88 ms |
| Assignment p50 | 13,918 ms |
| Assignment p95 | 16,019 ms |
| Assignment p99 | 27,526 ms |

HTTP latency measures how long the incoming-call request took to complete. Assignment time measures the call lifecycle from receipt until an agent was assigned, so the two values answer different questions and should not be compared as if they were the same metric.

This local run demonstrates correctness under the tested conditions, not certified production capacity. The high latency under this load is a clear optimization opportunity even though the run produced no failed requests, duplicate winners, or double-active agents.

## Possible improvements

- Add authentication, authorization, and audited agent identities.
- Move presence and Socket.IO rooms to Redis for horizontal scaling.
- Add an outbox pattern for guaranteed post-commit event delivery.
- Introduce cursor pagination for large call and event histories.
- Add production telemetry, structured tracing, alerting, and dashboards.
- Integrate a real telephony provider behind the existing interface.
- Add repeatable browser end-to-end tests against an ephemeral database.
- Define retention, privacy, and encryption policies for phone and event data.

## Use of artificial intelligence tools

AI-assisted tools were used during research, planning, implementation support, test design, diagnosis, and code review. Their output was treated as a proposal rather than evidence: repository changes were inspected, automated checks were executed, and integration claims were limited to scenarios actually observed.

The author remains responsible for understanding and defending the architecture, contracts, transactions, tests, limitations, and final code. No performance result or manual verification is attributed to the author unless it was actually performed and recorded.

## Stop the local environment

```powershell
docker compose down
```

To remove the local Docker volume as well:

```powershell
docker compose down --volumes
```

The second command deletes local PostgreSQL data and should only be used when that reset is intentional.
