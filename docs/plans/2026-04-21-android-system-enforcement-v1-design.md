# Android System Enforcement V1 Design

**Goal:** Add Android-native enforcement so PureLock can allow normal browsing while blocking known adult domains and explicit search terms across external browsers and search apps, starting with Chrome, Firefox, Opera Mini, and the Google app.

## Product Promise

PureLock V1 should behave like a selective shield, not a device lockdown:

- normal browsing remains available
- known adult domains are blocked across supported Android browser/search surfaces
- explicit typed searches are blocked before submission when the user is using the PureLock keyboard
- blocked actions are visible to the user through the existing dashboard/statistics surfaces

The honest V1 promise is not "inspect all encrypted web pages." It is:

- block known adult sites at the network layer
- block explicit typed searches at the input layer
- keep ordinary day-to-day browsing working

## Approved Scope

### In scope

- Android-only delivery
- local on-device VPN service for network enforcement
- custom PureLock keyboard for explicit query interception before submission
- browser/search coverage for Chrome, Firefox, Opera Mini, and the Google app
- shared policy engine so domain and keyword rules stay consistent across app UI and native services
- setup UI, health checks, and recovery actions for VPN and keyboard enablement
- local event logging and optional remote sync through the existing app state model

### Out of scope for V1

- iOS support
- TLS interception or decryption of arbitrary HTTPS page bodies
- AI moderation of full page content
- accessibility-service scraping of other apps
- device-owner / MDM enrollment
- "zero setup" activation without Android system consent

## Why This Architecture

The current Expo/React Native layer cannot enforce Android-wide browser behavior on its own. Android-native services are required.

Three enforcement approaches were considered:

1. VPN + PureLock keyboard
2. VPN + Accessibility service
3. VPN only

The selected design is **VPN + PureLock keyboard** because it is the strongest option that remains privacy-preserving, technically defensible, and realistic for Play Store-style distribution.

## Enforcement Model

### Layer 1: Local VPN service

The VPN service is responsible for network-level enforcement. It should:

- run as an Android `VpnService`
- operate as a foreground service with an always-on notification
- receive a local serialized policy snapshot from the app
- block requests to known adult hostnames/domains
- inspect DNS traffic and other host-level metadata when available
- opportunistically inspect visible URL/query fragments when they are observable without TLS interception
- emit block events that can later be consumed by the JS app

The VPN layer is the source of truth for cross-app domain blocking.

### Layer 2: PureLock keyboard

The keyboard is responsible for text-entry enforcement. It should:

- run as an Android `InputMethodService`
- evaluate the composed query text locally before commit/submit
- block explicit search terms and related pornographic phrases using the same keyword rules as the app
- allow safe queries to continue normally
- present an immediate local warning when an explicit term is blocked

The keyboard layer is the source of truth for typed-query blocking.

### Layer 3: In-app safe browser

The existing in-app safe browser remains useful as a first-party protected surface, but it is no longer the only enforcement path. It should continue using the same shared policy engine so the user gets consistent behavior whether they browse inside PureLock or in an external browser.

## Coverage Boundary

### Chrome

- adult domains: blocked by VPN
- explicit typed queries: blocked by PureLock keyboard
- normal browsing: allowed

### Firefox

- adult domains: blocked by VPN
- explicit typed queries: blocked by PureLock keyboard
- normal browsing: allowed

### Google app

- adult domains reached through web/search flows: blocked by VPN where hostnames are visible
- explicit typed queries: blocked by PureLock keyboard
- normal search usage: allowed

### Opera Mini

Opera Mini is the main risk surface in V1 because its proxy/compression model may reduce the visibility of destination hostnames from the device. The design should treat Opera Mini as a required validation case, not an assumed success.

Required V1 rule:

- validate on-device whether the VPN service can reliably detect enough destination information to enforce adult-domain blocking in Opera Mini

If validation fails, V1 must do one of the following explicitly:

1. mark Opera Mini as limited coverage in setup/status UI, or
2. block Opera Mini entirely while protection is active

The implementation plan should keep this as a gated decision based on device testing, not wishful design.

## Shared Policy Engine

The policy engine should live in TypeScript and produce a compact serialized snapshot for native services.

It should define:

- canonical blocked-domain list
- canonical blocked-keyword list
- normalization rules for domains and query text
- policy version string and checksum
- serialization/deserialization helpers
- small metadata describing the source and freshness of the policy snapshot

Native code should consume snapshots, not maintain a separate handwritten blocklist. This avoids drift between:

- safe browser
- keyboard
- VPN service
- reporting/statistics

## Data Flow

### App startup

1. JS app loads local settings and block lists.
2. JS creates or reads the current policy snapshot.
3. JS asks the native bridge for enforcement status.
4. JS surfaces setup health in dashboard/settings.
5. If native services are active and the policy snapshot is newer than the native copy, JS pushes the snapshot down.

### Explicit search attempt

1. User types a query in Chrome, Firefox, Google app, or another input surface.
2. If the active keyboard is PureLock, the keyboard evaluates the composed text.
3. If the query matches explicit policy, the keyboard blocks submission and logs a local event.
4. The app later syncs/displays that event through AppContext/statistics.

### Adult domain request

1. User requests a URL from any supported external browser/search app.
2. Traffic flows through the local VPN.
3. The VPN extracts the best available host signal.
4. If the host matches blocked-domain policy, the VPN drops or reroutes the request to a local blocked response.
5. The VPN records a block event and keeps the rest of device networking functional.

## UX and Setup Model

The app should be explicit about what is required:

- VPN consent must be granted in Android settings
- the PureLock keyboard must be enabled
- the PureLock keyboard must be selected when the user wants explicit-query blocking

Settings and dashboard should show:

- VPN consent granted / not granted
- VPN running / not running
- keyboard enabled / not enabled
- keyboard currently selected / not selected if detectable
- policy snapshot current / stale
- supported-browser coverage note, including Opera Mini validation state

The app should not claim "full protection active" when VPN or keyboard setup is incomplete.

## Failure Modes

### VPN unavailable

- app should say domain blocking is degraded or unavailable
- browser-wide protection claims should be suppressed

### Keyboard not selected

- app should say explicit typed-query blocking is unavailable outside the in-app browser
- domain blocking can still remain active through VPN

### Policy snapshot stale

- native services continue using the last applied snapshot
- app should indicate snapshot age and refresh/apply status

### Opera Mini destination visibility insufficient

- app should not silently pretend coverage exists
- setup/status UI should show limited coverage or require stronger fallback action

## Privacy and Trust

This design is intentionally local-first:

- no cloud dependency is required for blocking
- no TLS interception is performed
- no full page content is uploaded or decrypted
- query filtering occurs on-device
- domain and keyword policy evaluation occurs on-device

This is important because PureLock is a trust-sensitive product. Over-claiming or quietly performing invasive inspection would harm the product more than a narrower but honest V1.

## Testing Strategy

### Unit and JS-level tests

- policy normalization
- domain matching
- keyword tokenization and matching
- policy snapshot serialization/deserialization
- status-model shaping for UI

### Android-native tests

- VPN policy application
- host/domain matching against sample traffic metadata
- keyboard explicit-term matching and allow/block decisions
- native bridge status/reporting behavior

### Manual device QA

- Chrome adult domain attempt is blocked
- Chrome safe domain still loads
- Firefox adult domain attempt is blocked
- Google app explicit typed query is blocked by PureLock keyboard
- Opera Mini coverage is validated and documented honestly
- VPN can recover after app restart / device restart
- keyboard warnings are clear and not noisy for safe queries

## Rollout Recommendation

Deliver in phases:

1. shared policy engine
2. native bridge expansion
3. VPN service
4. keyboard service
5. setup and health UI
6. reporting and sync
7. browser validation matrix and release hardening

That order keeps the project honest: establish policy and native boundaries first, then land real enforcement, then surface UX claims only after verification.

## Success Criteria

V1 is successful when all of the following are true on Android production builds:

- PureLock can start a local VPN service with user consent
- adult domains are blocked in Chrome and Firefox while ordinary browsing still works
- explicit typed searches are blocked when the PureLock keyboard is active
- dashboard/settings clearly explain protection state and any degraded coverage
- statistics/reporting reflect native enforcement events
- Opera Mini support is either validated or explicitly marked limited with a documented fallback
