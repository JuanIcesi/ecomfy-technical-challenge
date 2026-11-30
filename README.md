# Ecomfy Technical Challenge

MVP foundation for a real-time call distribution system for insurance agents.
This phase provides a React client, a NestJS API, and a PostgreSQL database
connected through Prisma. Business features and real-time communication are not
implemented yet.

## Requirements

- Node.js 20.19 or newer (Node.js 22 LTS recommended)
- npm 10 or newer
- Docker with Docker Compose

## Project structure

```text
backend/     NestJS API and Prisma configuration
frontend/    React, Vite, and Tailwind CSS client
docs/        Existing challenge documentation
compose.yaml Local PostgreSQL service
```

## Initial setup

From the repository root, create the local environment files:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Install the locked dependencies:

```powershell
Set-Location backend
npm ci
npm run prisma:generate
Set-Location ../frontend
npm ci
Set-Location ..
```

The example credentials are intended only for the local Docker environment.
Change them if the database is exposed beyond your machine, and keep the three
environment files consistent.

## Run locally

Start PostgreSQL from the repository root:

```powershell
docker compose up -d
```

Start the API in a separate terminal:

```powershell
Set-Location backend
npm run start:dev
```

Start the frontend in another terminal:

```powershell
Set-Location frontend
npm run dev
```

Open `http://localhost:5173`. The page calls `http://localhost:3000/health`
and displays whether the API and database are connected.

The health endpoint can also be checked directly:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

## Validation commands

```powershell
Set-Location backend
npm test
npm run build
Set-Location ../frontend
npm run build
```

## Stop the database

```powershell
docker compose down
```

To also remove local PostgreSQL data, run `docker compose down --volumes`.
