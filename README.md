# PureLock Workspace

PureLock is a mobile-first focus and explicit-content blocking product prototype. This repository is organized as a pnpm workspace with mobile, API, and sandbox apps plus shared libraries for API contracts and database code.

## Workspace Layout

```text
apps/
  api-server/       Express API shell
  mobile/           Expo app
  mockup-sandbox/   Web sandbox and visual mockup package
lib/
  api-client-react/ Generated React Query client
  api-spec/         OpenAPI source and codegen config
  api-zod/          Generated Zod schemas
  db/               Database package and Drizzle config
scripts/            Workspace utility scripts
docs/
  plans/            Design and implementation plans
  reviews/          Audits and spreadsheet-style summaries
```

## Current Stage

- Phase 1: frontend structure and UI-system cleanup
- Product maturity: polished prototype / early alpha
- Backend maturity: skeletal
- Persistence: largely local-only in the mobile app

## Common Commands

```bash
pnpm install
pnpm dev:mobile
pnpm dev:mobile:replit
pnpm dev:api
pnpm dev:mockup
pnpm typecheck
pnpm codegen
```

`pnpm dev:mobile` uses a normal Expo start flow. `pnpm dev:mobile:replit` keeps the existing Replit-oriented startup command.

## What To Expect

This repo is being normalized into a professional monorepo shape. The mobile app is the primary product surface today. Backend and production-hardening work are intentionally deferred to later phases.
