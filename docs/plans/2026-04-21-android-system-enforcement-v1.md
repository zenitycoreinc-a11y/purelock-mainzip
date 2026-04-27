# Android System Enforcement V1 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn PureLock into an Android-first enforcement app that keeps normal browsing available while blocking known adult domains and explicit typed search terms across Chrome, Firefox, Opera Mini, and the Google app through a local VPN service plus a protected keyboard flow.

**Architecture:** Keep policy definition in TypeScript, serialize a canonical snapshot into the native layer, and implement Android-native VPN and keyboard services behind the existing Expo module boundary. The VPN owns cross-app domain blocking, the PureLock keyboard owns explicit query blocking, and the React Native app owns setup UX, health state, and reporting.

**Tech Stack:** Expo Router, React Native, TypeScript, Expo Modules API, Kotlin, Android `VpnService`, Android `InputMethodService`, AsyncStorage, existing mobile sync/AppContext services

---

### Task 1: Formalize the shared enforcement policy

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/policy.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/policy.test.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/filter.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/storage.ts`

**Step 1: Write the failing policy tests**

Cover:
- domain normalization strips protocol and `www.`
- keyword matching catches explicit phrases such as `hentai`, `naked ass`, `pussy`, and `dick`
- serialization produces a stable snapshot shape with version/checksum metadata
- policy imports the existing domain/keyword lists instead of duplicating them

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/policy.test.ts`

Expected: FAIL because `policy.ts` does not exist yet.

**Step 2: Add the canonical policy module**

Implement:
- a `createPolicySnapshot()` helper
- a `normalizeDomain()` helper
- a `matchKeyword()` helper that returns the matched term
- a snapshot type that can be passed to native code

**Step 3: Re-point filter helpers at the shared policy**

Make `src/services/filter.ts` consume the new policy logic so the in-app browser and native services use the same rules.

**Step 4: Re-run the focused tests**

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/policy.test.ts`

Expected: PASS

**Step 5: Verify type safety**

Run:
- `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 6: Commit**

```bash
git add apps/mobile/src/features/system-enforcement/policy.ts apps/mobile/src/features/system-enforcement/policy.test.ts apps/mobile/src/services/filter.ts apps/mobile/src/services/storage.ts
git commit -m "feat: add shared enforcement policy snapshot"
```

### Task 2: Expand the Expo native bridge contract

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/src/PureLockEnforcement.types.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/src/PureLockEnforcementModule.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/native.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/native.test.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockEnforcementModule.kt`

**Step 1: Write the failing JS bridge tests**

Cover:
- safe no-op behavior on web/iOS
- typed status shape returned from Android
- snapshot handoff method argument validation

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/native.test.ts`

Expected: FAIL because the new bridge methods do not exist.

**Step 2: Extend the shared native types**

Add types for:
- `vpnRunning`
- `keyboardEnabled`
- `keyboardSelected`
- `policyVersionApplied`
- bridge methods such as `requestVpnConsent`, `startProtection`, `stopProtection`, `applyPolicySnapshot`

**Step 3: Add minimal Kotlin bridge stubs**

Return placeholder values and no-op success where appropriate so the TypeScript bridge can compile before service logic exists.

**Step 4: Re-run the bridge tests**

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/native.test.ts`

Expected: PASS

**Step 5: Verify mobile type safety**

Run: `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 6: Commit**

```bash
git add apps/mobile/modules/purelock-enforcement/src/PureLockEnforcement.types.ts apps/mobile/modules/purelock-enforcement/src/PureLockEnforcementModule.ts apps/mobile/src/features/system-enforcement/native.ts apps/mobile/src/features/system-enforcement/native.test.ts apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockEnforcementModule.kt
git commit -m "feat: expand native enforcement bridge contract"
```

### Task 3: Add Android build and manifest foundations

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/app.json`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/eas.json`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/package.json`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/AndroidManifest.xml`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/build.gradle`

**Step 1: Add the failing verification step**

Run:
- `pnpm --dir apps/mobile exec expo config --type public`
- `pnpm --dir apps/mobile typecheck`

Expected: current build config does not yet describe the Android release path and native service requirements completely.

**Step 2: Add Android build metadata**

Ensure app config and EAS profiles support Android builds outside Expo Go.

**Step 3: Add native service declarations**

Prepare manifest entries for:
- VPN service
- keyboard/input method service
- any required service permissions and intent filters

Do not add full business logic yet; just establish the Android package structure and declarations.

**Step 4: Re-run config verification**

Run:
- `pnpm --dir apps/mobile exec expo config --type public`
- `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 5: Commit**

```bash
git add apps/mobile/app.json apps/mobile/eas.json apps/mobile/package.json apps/mobile/modules/purelock-enforcement/android/src/main/AndroidManifest.xml apps/mobile/modules/purelock-enforcement/android/build.gradle
git commit -m "chore: prepare android enforcement build foundations"
```

### Task 4: Implement the VPN service skeleton

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnService.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnController.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockNotificationFactory.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockVpnControllerTest.kt`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockEnforcementModule.kt`

**Step 1: Write the failing Android VPN controller tests**

Cover:
- applying a policy snapshot stores the current version
- start/stop transitions update running state
- missing consent is reported as a non-running state

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: FAIL because the controller/service files do not exist yet.

**Step 2: Add the controller and foreground-notification scaffolding**

Implement only enough logic to:
- track requested running state
- expose a stable status snapshot
- prepare for future packet parsing

**Step 3: Wire bridge methods to the controller**

Connect:
- `requestVpnConsent`
- `startProtection`
- `stopProtection`
- status refresh

**Step 4: Re-run the Android unit tests**

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: PASS

**Step 5: Commit**

```bash
git add apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnService.kt apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnController.kt apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockNotificationFactory.kt apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockVpnControllerTest.kt apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockEnforcementModule.kt
git commit -m "feat: add vpn enforcement service skeleton"
```

### Task 5: Add host/domain blocking inside the VPN layer

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockPolicyStore.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockHostMatcher.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockHostMatcherTest.kt`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnController.kt`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/native.ts`

**Step 1: Write the failing host-matcher tests**

Cover:
- `pornhub.com` blocks
- `www.xvideos.com` blocks
- safe domains do not block
- versioned policy snapshot can be applied and read back

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: FAIL because the matcher/store do not exist yet.

**Step 2: Implement the policy store**

Persist the latest policy snapshot in native storage accessible to the VPN service.

**Step 3: Implement the host matcher**

Support normalized exact and contains-style matching consistent with the TS policy engine.

**Step 4: Apply policy snapshots through the bridge**

Make the React Native side push snapshots into native storage whenever the policy version changes.

**Step 5: Re-run tests**

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: PASS

**Step 6: Commit**

```bash
git add apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockPolicyStore.kt apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockHostMatcher.kt apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockHostMatcherTest.kt apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockVpnController.kt apps/mobile/src/features/system-enforcement/native.ts
git commit -m "feat: add native host blocking policy store"
```

### Task 6: Add the PureLock keyboard service

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockInputMethodService.kt`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/res/xml/purelock_input_method.xml`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/res/layout/purelock_keyboard_view.xml`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockKeyboardMatcherTest.kt`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android/src/main/AndroidManifest.xml`

**Step 1: Write the failing keyboard matcher tests**

Cover:
- safe query passes
- explicit phrases such as `hentai`, `naked ass`, and `pussy` are blocked
- the matcher returns the matched term for event logging

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: FAIL because the keyboard matcher/service do not exist yet.

**Step 2: Implement the keyboard-side matcher**

Use the same serialized keyword policy already generated by TypeScript.

**Step 3: Add the input method service**

Implement only enough UI/logic to:
- accept composed text
- decide allow/block
- suppress blocked commits
- surface a local warning

**Step 4: Register the input method resources**

Add the XML/service metadata and manifest registration.

**Step 5: Re-run tests**

Run: `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: PASS

**Step 6: Commit**

```bash
git add apps/mobile/modules/purelock-enforcement/android/src/main/java/expo/modules/purelockenforcement/PureLockInputMethodService.kt apps/mobile/modules/purelock-enforcement/android/src/main/res/xml/purelock_input_method.xml apps/mobile/modules/purelock-enforcement/android/src/main/res/layout/purelock_keyboard_view.xml apps/mobile/modules/purelock-enforcement/android/src/test/java/expo/modules/purelockenforcement/PureLockKeyboardMatcherTest.kt apps/mobile/modules/purelock-enforcement/android/src/main/AndroidManifest.xml
git commit -m "feat: add purelock keyboard query blocking"
```

### Task 7: Model setup and health state in the app

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/status.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/native.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/status.test.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/storage.ts`

**Step 1: Write the failing status-model tests**

Cover:
- VPN not granted means protection is degraded
- keyboard not selected means query blocking is degraded
- stale policy version is surfaced in the UI model

Run: `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/status.test.ts`

Expected: FAIL because the richer status model does not exist yet.

**Step 2: Add the app-facing enforcement status shape**

Model:
- VPN consent
- VPN running
- keyboard enabled
- keyboard selected
- policy applied version
- Opera Mini validation state

**Step 3: Load the native status into AppContext**

Persist a lightweight health snapshot and refresh it when settings/dashboard surfaces mount.

**Step 4: Re-run tests and typecheck**

Run:
- `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/status.test.ts`
- `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 5: Commit**

```bash
git add apps/mobile/src/features/system-enforcement/status.ts apps/mobile/src/features/system-enforcement/native.ts apps/mobile/src/state/AppContext.tsx apps/mobile/src/features/system-enforcement/status.test.ts apps/mobile/src/services/storage.ts
git commit -m "feat: add enforcement health model"
```

### Task 8: Build the setup and status UI

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/screens/SystemEnforcementScreen.tsx`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/system-enforcement/index.ts`
- Create: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/app/system-enforcement.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/settings/screens/SettingsScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/dashboard/screens/DashboardScreen.tsx`

**Step 1: Write the failing UI-level expectations**

At minimum, define testable behavior for:
- degraded protection messaging
- action buttons for VPN consent, keyboard settings, and keyboard picker
- Opera Mini coverage note

If UI test harness is too thin, document the expectations in a focused component smoke test or manual QA checklist file before implementation.

**Step 2: Add the dedicated setup screen**

Show:
- current protection state
- repair actions
- explanation of what VPN vs keyboard covers

**Step 3: Link the screen from settings and dashboard**

Do not claim "Shield is active" unless the real native state supports that claim.

**Step 4: Verify**

Run:
- `pnpm --dir apps/mobile typecheck`

If a runnable preview is available later, manually verify the new screen after implementation.

**Step 5: Commit**

```bash
git add apps/mobile/src/features/system-enforcement/screens/SystemEnforcementScreen.tsx apps/mobile/src/features/system-enforcement/index.ts apps/mobile/app/system-enforcement.tsx apps/mobile/src/features/settings/screens/SettingsScreen.tsx apps/mobile/src/features/dashboard/screens/DashboardScreen.tsx
git commit -m "feat: add system enforcement setup ui"
```

### Task 9: Report native block events into statistics

**Files:**
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/state/AppContext.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/storage.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/services/sync.ts`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/src/features/statistics/screens/StatisticsScreen.tsx`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/src/PureLockEnforcement.types.ts`

**Step 1: Write the failing reporting tests**

Cover:
- VPN host blocks become `website` events
- keyboard query blocks become `search` events
- matched terms are stored as reasons without breaking current stats rollups

Run:
- `pnpm --dir apps/mobile exec node --import tsx --test src/services/protection.test.ts`

Expected: FAIL or require new test cases because native-event ingestion does not exist yet.

**Step 2: Add native event payload types**

Define bridge event payloads for block reporting.

**Step 3: Route native events through AppContext**

Map native block events into the current local statistics storage model and sync pipeline.

**Step 4: Re-run the focused tests**

Run:
- `pnpm --dir apps/mobile exec node --import tsx --test src/services/protection.test.ts`
- `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 5: Commit**

```bash
git add apps/mobile/src/state/AppContext.tsx apps/mobile/src/services/storage.ts apps/mobile/src/services/sync.ts apps/mobile/src/features/statistics/screens/StatisticsScreen.tsx apps/mobile/modules/purelock-enforcement/src/PureLockEnforcement.types.ts
git commit -m "feat: ingest native enforcement events"
```

### Task 10: Validate browser coverage and lock down release criteria

**Files:**
- Create: `C:/Pure-Lock-1/Pure-Lock-1/docs/plans/android-system-enforcement-qa-checklist.md`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/docs/plans/2026-04-21-android-system-enforcement-v1-design.md`
- Modify: `C:/Pure-Lock-1/Pure-Lock-1/docs/plans/2026-04-21-android-system-enforcement-v1.md`

**Step 1: Build the Android app on a real device/emulator path**

Run one of:
- `pnpm --dir apps/mobile exec expo run:android`
- `pnpm --dir apps/mobile android:native`

Expected: Android build succeeds after native services are wired.

**Step 2: Execute the manual browser matrix**

Verify:
- Chrome blocks adult domains and allows safe domains
- Firefox blocks adult domains and allows safe domains
- Google app blocks explicit typed searches when PureLock keyboard is active
- Opera Mini is either validated or explicitly marked limited coverage

**Step 3: Write the QA checklist**

Capture:
- setup flow
- VPN restart behavior
- keyboard enable/select behavior
- per-browser observations
- known limitations

**Step 4: Update the design/plan docs if reality differs**

If Opera Mini cannot be honestly supported with the VPN design, record the limitation and fallback decision explicitly in both docs.

**Step 5: Commit**

```bash
git add docs/plans/android-system-enforcement-qa-checklist.md docs/plans/2026-04-21-android-system-enforcement-v1-design.md docs/plans/2026-04-21-android-system-enforcement-v1.md
git commit -m "docs: add android enforcement qa checklist"
```

### Task 11: Final verification

**Files:**
- Review current repo state only

**Step 1: Run the JS verification suite**

Run:
- `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/policy.test.ts`
- `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/native.test.ts`
- `pnpm --dir apps/mobile exec node --import tsx --test src/features/system-enforcement/status.test.ts`
- `pnpm --dir apps/mobile typecheck`

Expected: PASS

**Step 2: Run the Android native unit tests**

Run:
- `Set-Location C:/Pure-Lock-1/Pure-Lock-1/apps/mobile/modules/purelock-enforcement/android; .\gradlew testDebugUnitTest`

Expected: PASS

**Step 3: Review release blockers**

Explicitly record any remaining blockers around:
- VPN consent edge cases
- keyboard selection detection
- Opera Mini coverage
- production signing/build setup

**Step 4: Commit**

```bash
git add .
git commit -m "chore: verify android enforcement v1"
```
