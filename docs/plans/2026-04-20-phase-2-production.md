# Phase 2 Production Functionality Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn PureLock into a production-capable beta by adding real backend persistence, mobile sync, accountability workflows, and release-hardening beyond the current frontend-only prototype.

**Architecture:** Keep the current Expo mobile UI as the product shell, make the Express API and Drizzle schema the durable system of record, and introduce install-scoped sync services that preserve the current offline-first feel while moving state off-device. Use OpenAPI as the shared contract between server and mobile.

**Tech Stack:** Expo Router, React Native, TypeScript, Express, Drizzle ORM, PostgreSQL, OpenAPI, Orval, Node test runner

---

### Task 1: Add backend state foundation

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/lib/db/src/schema/index.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/lib/db/src/index.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/lib/api-spec/openapi.yaml`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/routes/index.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/routes/state.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/routes/state.test.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/package.json`

**Step 1: Write the failing backend state tests**

Cover:
- getting default state for a new install id
- upserting settings and focus state
- appending block events and returning updated statistics

Run: `pnpm --dir apps/api-server exec node --import tsx --test src/routes/state.test.ts`
Expected: FAIL because the route and persistence layer do not exist yet.

**Step 2: Define the database schema**

Add typed tables for:
- installs
- app_state
- block_events
- accountability_invites

Include zod-backed insert/update shapes where appropriate.

**Step 3: Expand the API contract**

Add OpenAPI operations for:
- `GET /state`
- `PUT /state/settings`
- `PUT /state/focus`
- `POST /events/block`
- `POST /accountability/invite`

**Step 4: Implement the state routes**

Use install-scoped identity via request header such as `x-install-id`.
Keep handlers thin and validate payloads before persistence.

**Step 5: Re-run the focused tests**

Run: `pnpm --dir apps/api-server exec node --import tsx --test src/routes/state.test.ts`
Expected: PASS

**Step 6: Verify package type safety**

Run:
- `pnpm --filter @workspace/api-server typecheck`
- `pnpm --filter @workspace/db typecheck`

Expected: PASS

### Task 2: Generate and expose typed client support

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/lib/api-spec/openapi.yaml`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/lib/api-client-react/src/index.ts`
- Modify: generated client output via `pnpm codegen`

**Step 1: Run code generation after the new contract exists**

Run: `pnpm codegen`
Expected: generated client includes the new state and accountability endpoints.

**Step 2: Verify client exports**

Ensure the generated React Query hooks and schemas are exposed cleanly from `lib/api-client-react`.

**Step 3: Run a lightweight type check**

Run: `pnpm --filter @workspace/api-client-react typecheck`
Expected: PASS

### Task 3: Add mobile install identity and sync service

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/storage.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/install-id.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/sync.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/sync.test.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`

**Step 1: Write the failing sync tests**

Cover:
- install id persistence
- serializing local settings into API payloads
- merging server state back into local app state

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/services/sync.test.ts`
Expected: FAIL because the install identity and sync service do not exist yet.

**Step 2: Add install identity**

Persist a durable install id locally and expose a helper to retrieve it.

**Step 3: Implement the sync service**

Add functions for:
- `bootstrapRemoteState`
- `pushSettings`
- `pushFocusSession`
- `recordBlockEvent`

**Step 4: Wire AppContext to bootstrap and push**

Keep local UX responsive, but mirror state changes to the backend when configured.

**Step 5: Re-run sync tests**

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/services/sync.test.ts`
Expected: PASS

### Task 4: Make accountability real

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/accountability/screens/AccountabilityScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/routes/state.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/accountability/accountability.test.ts`

**Step 1: Write failing tests for invite creation/linking behavior**

Cover:
- invite creation returns a persisted code
- linking stores partner info against that code

**Step 2: Implement server invite persistence**

Store invite ownership and linking metadata in the backend.

**Step 3: Replace purely local accountability behavior in mobile**

Use the sync layer instead of generating an in-memory-only invite code.

**Step 4: Verify tests and typecheck**

Run targeted tests plus:
- `pnpm --filter @workspace/mobile typecheck`
- `pnpm --filter @workspace/api-server typecheck`

### Task 5: Make focus and statistics reliable

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/focus/screens/FocusScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/statistics/screens/StatisticsScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/routes/state.ts`

**Step 1: Write failing tests for persisted focus sessions and statistics rollups**

Cover:
- resuming an active focus session after reload
- reflected block event counts by type and period

**Step 2: Persist focus lifecycle transitions remotely**

Push focus start/end to the backend through the sync layer.

**Step 3: Use server-backed statistics when available**

Normalize event and aggregate reads from the backend into the existing statistics screen.

**Step 4: Verify**

Run targeted tests and mobile typecheck.

### Task 6: Integrate safe browser reporting

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/safe-browser/browserRules.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/safe-browser/screens/SafeBrowserScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`

**Step 1: Write failing tests for block event reporting**

Ensure blocked searches and domains produce correctly typed event payloads.

**Step 2: Route safe-browser block events through the sync layer**

Keep the immediate local warning UX, but send durable events to the backend.

**Step 3: Verify**

Run:
- `pnpm --dir apps/mobile exec node --import tsx --test src/features/safe-browser/browserRules.test.ts`
- `pnpm --filter @workspace/mobile typecheck`

### Task 7: Production hardening

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/app.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/api-server/src/index.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/.codex/environments/environment.toml` if needed
- Create: `C:/Pure-Lock-1/Pure-Lock-1/docs/plans/production-checklist.md`

**Step 1: Add env validation and startup guardrails**

Fail fast on missing `PORT`, `DATABASE_URL`, and any required API configuration.

**Step 2: Verify server build**

Run:
- `pnpm --filter @workspace/api-server build`
- `pnpm --filter @workspace/api-server start` with required env

Expected: server starts cleanly.

**Step 3: Verify mobile production build path**

Run the existing mobile build script and document blockers explicitly if native signing or platform credentials are missing.

**Step 4: Write the production checklist**

Include:
- env vars
- database push/migration step
- API start/build
- mobile build command
- manual smoke test list

### Task 8: Final verification and gap review

**Files:**
- Review current repo state

**Step 1: Run final verification**

Run:
- `pnpm --filter @workspace/mobile test`
- `pnpm --filter @workspace/mobile typecheck`
- `pnpm --filter @workspace/api-server typecheck`
- targeted server tests

**Step 2: Re-open the web preview and sanity check the key flows**

Check:
- dashboard loads
- settings appearance toggle works
- focus flow still renders
- accountability screen still works

**Step 3: Write residual gaps**

Document anything still blocking a truly public production launch, especially:
- auth
- push notifications
- native enforcement
- deployment credentials
