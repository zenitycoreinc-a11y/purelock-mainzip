# Phase 1 Frontend Restructure Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restructure the repo into a clear monorepo and reorganize the Expo app into a professional feature-based frontend layout without changing product behavior.

**Architecture:** Rename `artifacts` to `apps`, add a real pnpm workspace root, keep Expo Router as the route shell, and move implementation code into `apps/mobile/src` by feature and system boundary. Preserve current routes and logic while improving discoverability.

**Tech Stack:** pnpm workspaces, Expo Router, React Native, TypeScript, Express, Drizzle, Orval

---

### Task 1: Add repo-level structure and docs

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/package.json`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/pnpm-workspace.yaml`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/README.md`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/docs/reviews/repo-audit.csv`

**Step 1: Create the root workspace manifest**

Define the workspace packages for `apps/*`, `lib/*`, and `scripts`, plus small root scripts for `typecheck` and app entrypoints.

**Step 2: Create the pnpm workspace file**

Include:
- `apps/*`
- `lib/*`
- `scripts`

**Step 3: Write the root README**

Document:
- repo purpose
- directory layout
- how to install
- how to run mobile and API packages
- current project maturity

**Step 4: Write the CSV audit**

Include columns:
- `area`
- `current_state`
- `risk`
- `phase`
- `recommendation`
- `owner`

**Step 5: Verify the files are internally consistent**

Check that workspace paths match the renamed repo structure planned for later tasks.

### Task 2: Rename application directories

**Files:**
- Move: `C:/Pure-Lock-1/Pure-Lock-1/artifacts` to `C:/Pure-Lock-1/Pure-Lock-1/apps`
- Modify: files that reference `artifacts/*`

**Step 1: Search for repo path references**

Find any source or docs references to `artifacts/`.

**Step 2: Rename the directory**

Move `artifacts/` to `apps/`.

**Step 3: Update references**

Fix any broken paths in docs or scripts after the move.

**Step 4: Run a lightweight sanity check**

Confirm the three apps still exist at:
- `apps/mobile`
- `apps/api-server`
- `apps/mockup-sandbox`

### Task 3: Create the mobile app target structure

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/components/*`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/*`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/*`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/*`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/theme/*`

**Step 1: Create empty target directories**

Create the new internal source layout before moving code.

**Step 2: Move shared UI components**

Move reusable components like animated counters, progress rings, keyboard helpers, and error boundaries into `src/components`.

**Step 3: Move theme files**

Move palette, colors, and color hooks into `src/theme`.

**Step 4: Move services and state**

Move storage and filter logic into `src/services`.
Move app context into `src/state`.

**Step 5: Move screen implementations by feature**

Create feature folders and move the current screen files into each feature’s `screens` folder.

### Task 4: Reduce Expo Router files to route wrappers

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/app/_layout.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/app/onboarding.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/app/(tabs)/*.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/tsconfig.json`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/babel.config.js`

**Step 1: Update aliases**

Point the existing `@/` alias to the new `src` structure where needed.

**Step 2: Convert route files into thin wrappers**

Each route file should only import and export its screen component.

**Step 3: Update provider imports**

Change the root layout to import from `src/state`, `src/components`, and `src/theme`.

**Step 4: Verify route names remain stable**

Preserve:
- `/onboarding`
- `/(tabs)/index`
- `/(tabs)/statistics`
- `/(tabs)/browser`
- `/(tabs)/focus`
- `/(tabs)/settings`
- hidden support screens

### Task 5: Clean naming and developer ergonomics

**Files:**
- Modify: mobile route wrappers and feature exports
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/package.json`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/README.md`

**Step 1: Normalize file naming**

Prefer consistent screen filenames and feature export points.

**Step 2: Add mobile package documentation**

Explain:
- route shell vs `src`
- where to place new screens
- where to place shared UI
- where service/state code belongs

**Step 3: Add package-level scripts only if necessary**

Keep script churn minimal. Do not add tooling unless it improves the developer entrypoint.

### Task 6: Verify the restructure

**Files:**
- Test: repo and mobile package configuration

**Step 1: Run directory sanity checks**

List the new root and mobile source structure.

**Step 2: Run lightweight type or config checks if available**

Preferred commands:
- `pnpm -r typecheck`
- `pnpm --filter @workspace/mobile typecheck`

If package installation state prevents verification, document the blocker explicitly.

**Step 3: Review for leftover old paths**

Search for stale references to:
- `artifacts/`
- old top-level mobile folders after migration

**Step 4: Summarize the phase 1 result**

Report:
- what changed
- what still belongs to phase 2, 3, and 4
- what was intentionally deferred
