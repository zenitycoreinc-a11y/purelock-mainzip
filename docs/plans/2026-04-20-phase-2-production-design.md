# Phase 2 Production Functionality Design

**Goal:** Move PureLock from polished prototype to production-capable beta by replacing local-only state with a real backend, syncing the mobile app to persisted server data, and hardening the release path.

## Product Direction

Phase 1 completed the repo reshape and a substantial UI cleanup. Phase 2 shifts the center of gravity from interface polish to functional correctness and operational readiness. The primary app surfaces already exist:

- dashboard
- statistics
- safe browser
- focus mode
- accountability
- settings

What is missing is the production substrate behind them. Today the mobile app is largely local-only, the API only exposes health, the database package has no real schema, and the generated client is effectively unused. Phase 2 will treat the current mobile UI as the product shell and wire it to a real persisted system.

## Recommended Approach

Use a staged production-beta architecture:

1. Add a backend data model for install-scoped app state, block events, focus sessions, and accountability invites.
2. Expose a typed REST API described in OpenAPI and implemented in the Express server.
3. Introduce mobile sync services that preserve offline-first behavior but persist to the backend when available.
4. Add release hardening around env validation, testable server modules, and production build verification.

This is the most pragmatic path because it makes the existing app real without requiring a full account system up front. Install-scoped identity is sufficient for a production beta and unblocks the features the user can actually touch. Full multi-user auth can still be layered on later if needed.

## Scope for Phase 2

### In scope

- Real database schema
- Typed API contract beyond `/healthz`
- Persisted app settings and statistics
- Persisted focus session state
- Persisted block-event ingestion and statistics rollups
- Accountability invite creation and partner linking
- Mobile sync service integration
- API/server testability and build verification

### Out of scope for this slice

- OS-level enforcement against other installed apps
- Real browser engine integration
- Push notifications
- Managed cloud deployment and observability vendor setup
- Full email/password or OAuth user accounts

Those items remain important, but they are not the shortest path to “working production app” for the current codebase.

## Architecture

### Backend

The API server becomes the source of truth for durable state. Introduce repositories or service modules behind the Express routes so route handlers stay thin. The database package will define typed tables and zod-backed insert/update shapes. OpenAPI remains the contract source and continues generating the mobile client.

### Mobile

The mobile app remains offline-first in feel, but persistence becomes hybrid:

- local storage remains a cache/bootstrap layer
- sync service reads and writes to the API
- server-backed state is normalized into the existing AppContext

This avoids a full state management rewrite while still moving the data model to the backend.

### Identity

Use install-scoped identity first. The app generates and stores a durable install identifier locally, and API routes operate on that identifier. This is enough to support:

- synced settings
- synced block events
- synced focus state
- accountability invite ownership

## Feature Sequencing

1. Backend state foundation
2. Mobile sync integration
3. Accountability workflow
4. Focus and stats reliability
5. Safe browser reporting integration
6. Production hardening and release verification

That order keeps dependencies forward-only and prevents building feature behavior on top of another local-only layer.

## Testing Strategy

- Add focused Node tests for pure logic first
- Add API tests around repositories and route behavior
- Keep mobile tests focused on state and sync helpers where practical
- Run package typechecks after each slice
- Keep Expo web preview alive for visual sanity checks after UI-adjacent integration work

## Risks

- Large diff surface across API contract, DB schema, and mobile state
- Current server package has almost no test scaffolding
- Mobile app still assumes purely local persistence in several places

The mitigation is to start with the narrowest real backend slice: app state and event persistence, then integrate upward from there.
