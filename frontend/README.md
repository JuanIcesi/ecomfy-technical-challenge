# Ecomfy Connect Frontend

Ecomfy Connect is the operations interface for monitoring call-distribution readiness and managing insurance agents. Phase 2 provides the responsive application shell, live system health, agent metrics, and agent management workflows.

## Requirements

- Node.js compatible with Vite 8
- The Ecomfy API available at `http://localhost:3000` by default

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

- `/` — operational overview, system health, and real agent availability metrics
- `/agents` — agent listing, filters, creation, editing, and status management
- `/calls` — future call monitoring placeholder
- `/simulator` — future call simulator placeholder
- `/workspace` — future agent workspace placeholder

## API integration

The frontend uses the following Phase 2 endpoints:

- `GET /health`
- `GET /agents`
- `GET /agents/:id`
- `POST /agents`
- `PATCH /agents/:id`
- `PATCH /agents/:id/status`
- `GET /campaigns`
- `GET /products`

Requests are handled by the services in `src/services`. Backend error messages can be either strings or arrays and are normalized before reaching the interface. Agent rows are changed only after the backend confirms a create, edit, or status request.

## Testing scope

The automated suite uses mocked API functions and test-only fixtures. It covers form validation, agent rendering, search and status filtering, creation, editing, status changes, backend validation messages, duplicate emails, and connection errors.

These are isolated frontend tests. Real integration remains dependent on a running NestJS API and PostgreSQL database; the application shows explicit loading and connection-error states when they are unavailable.
