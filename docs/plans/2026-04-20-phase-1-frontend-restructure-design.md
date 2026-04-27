# Phase 1 Frontend Restructure Design

**Date:** 2026-04-20

**Scope:** Repo structure, Expo app structure, UI-system organization, and documentation only. No new product features or backend expansion in this phase.

## Goal

Turn the repo into a legible monorepo and make the mobile app feel like a professionally organized Expo application. The result should be easy to open, navigate, and extend without guessing where screens, shared components, state, or services belong.

## Current State

- The repo uses app-style packages but has no root workspace manifest.
- `artifacts/` contains real applications, which makes the repo read like build output instead of source code.
- The Expo app mixes routes, screens, business logic, storage, visual tokens, and reusable components across top-level folders.
- Shared packages exist, but the repo has no clear entrypoint or developer onboarding document.
- The backend and database packages are still skeletal, so phase 1 should avoid pretending the product is more complete than it is.

## Desired End State

### Repo Layout

```text
apps/
  api-server/
  mobile/
  mockup-sandbox/
docs/
  plans/
  reviews/
lib/
  api-client-react/
  api-spec/
  api-zod/
  db/
scripts/
package.json
pnpm-workspace.yaml
README.md
```

### Mobile App Layout

```text
apps/mobile/
  app/
    _layout.tsx
    onboarding.tsx
    (tabs)/
  src/
    components/
    features/
      accountability/
      dashboard/
      focus/
      onboarding/
      safe-browser/
      settings/
      statistics/
    services/
    state/
    theme/
```

The `app/` directory stays as the Expo Router shell. Screen implementations move into `src/features/*/screens`. Shared UI stays in `src/components`. State and persistence boundaries move into `src/state` and `src/services`. Theme and design tokens move into `src/theme`.

## Design Decisions

### 1. Rename `artifacts/` to `apps/`

This is the highest-signal structural fix. It aligns the repo with common monorepo conventions and makes intent obvious on first open.

### 2. Add a real root workspace contract

The repo already behaves like a pnpm workspace because package manifests use `catalog:` and `workspace:*`. Phase 1 adds:

- root `package.json`
- root `pnpm-workspace.yaml`
- root scripts for `dev`, `typecheck`, and package-specific entrypoints

This gives the repo a clear installation and navigation surface.

### 3. Keep Expo Router, reduce route-file responsibility

Expo Router remains the navigation layer. Route files become minimal wrappers that import screen components from `src/features`. This preserves navigation behavior while making the feature code discoverable.

### 4. Favor feature modules over a flat folder map

Current top-level folders make small projects easy to start but hard to scale. A feature-first layout better matches how native teams read code: by feature, then by shared system.

### 5. Separate visual system from feature logic

Colors, palette, and UI primitives should not live beside persistence or filtering logic. Phase 1 introduces a cleaner split:

- `src/theme` for tokens and hooks
- `src/components` for reusable UI
- `src/services` for storage/filter/service boundaries
- `src/state` for app providers and global state

## UI and UX Guidance for Phase 1

Phase 1 does not redesign every screen. It standardizes the UI system and file organization so visual improvements happen from a stable base.

Applied guidance:

- iOS interfaces should prioritize clarity, hierarchy, and deference to content. Source: Apple Design Tips and Human Interface Guidelines.
- Mobile interfaces should use consistent navigation, clear emphasis, and ergonomic touch targets. Source: Material 3 and Android quality guidance.
- Expo Router projects should keep the router surface small and move app code into `src`. Source: Expo Router `src` directory guidance.

References:

- https://developer.apple.com/design/tips/
- https://m3.material.io/
- https://developer.android.com/docs/quality-guidelines/core-app-quality
- https://docs.expo.dev/router/reference/src-directory/

## Non-Goals

- No new backend features
- No auth system
- No real device-level blocking implementation
- No analytics stack
- No comprehensive testing phase beyond sanity verification of the reorganization

## Risks

- Large file moves can break path aliases and imports.
- Route wrappers can drift if moved too aggressively.
- The app contains local-only logic; phase 1 must avoid implying production enforcement where none exists.

## Mitigations

- Preserve route names and screen behavior where possible.
- Move logic in small slices with import verification after each group.
- Keep the shared package names stable in this phase.
- Add documentation and a spreadsheet-style audit so the repo is readable even before phase 2.

## Deliverables

- Renamed `apps/` directory
- Root workspace manifest and README
- Reorganized Expo app structure under `apps/mobile/src`
- Spreadsheet-friendly repo audit at `docs/reviews/repo-audit.csv`
- Updated import paths and alias usage to match the new structure

