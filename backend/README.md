# Ecomfy Connect Backend

NestJS API for the Ecomfy Connect call distribution MVP. This phase contains
agent, campaign, and product management. Call routing and real-time features are
intentionally out of scope.

## Setup

Copy the example environment file and install locked dependencies:

```powershell
Copy-Item .env.example .env
npm ci
npm run prisma:generate
```

Start PostgreSQL from the repository root before applying migrations:

```powershell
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

The tests in this repository are unit tests that use mocked Prisma clients.
They do not modify or verify a PostgreSQL database.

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

## Data model and future phases

`AgentCampaign` and `AgentProduct` implement explicit many-to-many relations.
Their compound primary keys prevent duplicate associations. Reverse indexes on
`campaignId` and `productId` support future eligibility queries that start from
a campaign or product.

The next phase can relate `Call` to its campaign and product, `CallOffer` to the
eligible agent and call, and `CallEvent` to the call lifecycle. `WebhookEvent`
can retain provider input independently. Those tables are not created yet so
their final constraints can be designed with the routing workflow.

## Database verification

The initial migration was generated with Prisma 6.12 and applied successfully
to PostgreSQL 17. The seed was executed twice against the same database and the
final counts remained at three campaigns, three products, and six agents.
