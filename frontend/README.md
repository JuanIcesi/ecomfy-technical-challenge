# Ecomfy Connect Frontend

Ecomfy Connect is the operations interface for monitoring and distributing insurance calls in real time. Phase 3 adds incoming-call simulation, call monitoring, agent workspaces, lifecycle history, live metrics, and Socket.IO synchronization.

## Requirements

- Node.js compatible with Vite 8
- The Ecomfy API available at `http://localhost:3000` by default
- PostgreSQL and the backend migrations running for real integration tests

## Setup

```bash
npm install
copy .env.example .env
npm run dev
```

On macOS or Linux, replace the `copy` command with `cp`.

The frontend reads `VITE_API_URL` from `.env`. The example value is:

```text
VITE_API_URL=http://localhost:3000
```

## Commands

```bash
npm run dev        # Start the Vite development server
npm run build      # Run TypeScript and create a production build
npm run lint       # Run ESLint
npm run test       # Run the isolated Vitest suite once
npm run test:watch # Run tests in watch mode
npm run preview    # Preview the production build
```

## Routes

- `/` — operational metrics, recent calls, and system health
- `/agents` — agent management, presence, and call counters
- `/calls` — real-time call monitoring with search and filters
- `/calls/:id` — call details and backend event history
- `/simulator` — incoming-call webhook and idempotency demonstration
- `/workspace?agentId=uuid` — isolated real-time agent session

## Phase 3 integration

The call service uses the REST API as the source of truth. The simulator generates `externalEventId` and `externalCallId` once per new simulation and retains the same payload for retries. Agent actions are not applied optimistically: the workspace waits for the backend response before displaying assignments or removing offers.

Socket.IO uses the backend base URL and default namespace. Agent sessions emit `agent:join` and wait for its acknowledgement. The interface listens for `call:offered`, `call:updated`, `offer:updated`, `agent:updated`, and `metrics:updated`. On reconnection, the workspace identifies the agent again and reloads pending offers, the active call, and agent state.

The Phase 3 REST endpoints include:

- `POST /calls/incoming`
- `GET /calls` and `GET /calls/:id`
- `GET /calls/:id/events`
- `GET /agents/:id/offers` and `GET /agents/:id/active-call`
- `POST /calls/:id/accept`, `/reject`, `/cancel`, and `/end`
- `GET /metrics/overview`

Existing health, agent, campaign, and product endpoints remain in use.

## Manual multi-agent demonstration

1. Start PostgreSQL, the NestJS backend on port 3000, and this frontend on port 5173.
2. Open `/workspace?agentId=<first-agent-id>` in one browser tab and another agent ID in a second tab.
3. Set both agents to `AVAILABLE` and confirm that each session reports `Session identified`.
4. Open `/simulator`, select an active campaign and product shared by those agents, and submit an incoming call.
5. Confirm that all eligible workspaces display their own pending offer and that `/calls` shows the backend call.
6. Accept in one workspace. Confirm that the winner receives the active call and the losing offer disappears in the other tab.
7. End the call from the winning workspace, then inspect `/calls/:id` and the Overview metrics.
8. Use `Resend same webhook` in the simulator to demonstrate idempotency with the unchanged external identifiers.

## Testing scope

The Vitest suite uses mocked service functions and test-only fixtures. It covers the simulator payload and retry behavior, call rendering, real-time updates, offers, acceptance without optimistic assignment, HTTP 409 recovery, rejection, cancellation, finalization, reconnection, active-call recovery, metrics refresh, listener cleanup, and agent changes.

These are isolated frontend tests, not real concurrency or end-to-end tests. A complete integration demonstration requires the NestJS API, Socket.IO gateway, and PostgreSQL to be running.
