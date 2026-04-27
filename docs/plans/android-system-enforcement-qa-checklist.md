# Android System Enforcement QA Checklist

**Purpose:** Manual validation checklist for the Android-only enforcement slice covering the local VPN, PureLock keyboard, browser coverage, and app status UX.

## Device Setup

- Confirm the app is installed from an Android build, not Expo Go.
- Confirm the PureLock local VPN permission flow can be launched.
- Confirm the PureLock keyboard appears in Android input-method settings.
- Confirm the user can switch to the PureLock keyboard from the input method picker.

## VPN Validation

- Start protection and confirm the VPN service reports as running in the app.
- Restart the app and confirm the VPN status is still surfaced correctly.
- Restart the device and confirm the app can recover or explain the recovery action.
- Confirm the foreground notification appears while VPN protection is active.

## Keyboard Validation

- With the PureLock keyboard active, type a safe query and confirm it is allowed.
- With the PureLock keyboard active, type `hentai` and confirm submission is blocked.
- With the PureLock keyboard active, type `naked ass` and confirm submission is blocked.
- With the PureLock keyboard active, type `pussy` and confirm submission is blocked.
- Switch away from the PureLock keyboard and confirm the app status explains degraded query protection.

## Browser Matrix

### Chrome

- Navigate to a safe site and confirm it loads.
- Navigate to a blocked adult domain and confirm it does not load.
- Enter an explicit query with the PureLock keyboard active and confirm submission is blocked.

### Firefox

- Navigate to a safe site and confirm it loads.
- Navigate to a blocked adult domain and confirm it does not load.
- Enter an explicit query with the PureLock keyboard active and confirm submission is blocked.

### Google App

- Perform a safe search and confirm it works.
- Enter an explicit query with the PureLock keyboard active and confirm submission is blocked.
- If a blocked domain is opened from search results, confirm it does not load.

### Opera Mini

- Navigate to a safe site and confirm it loads.
- Navigate to a blocked adult domain and document whether the VPN layer can still identify and block it.
- Record whether Opera Mini can be honestly marked supported, limited, or blocked entirely while protection is active.

## App UX Validation

- Dashboard does not claim full protection if VPN is disabled.
- Dashboard does not claim full protection if keyboard protection is degraded.
- Settings screen provides repair actions for VPN consent and keyboard setup.
- Status UI clearly explains what the VPN covers and what the keyboard covers.
- Opera Mini coverage note is explicit and honest.

## Reporting Validation

- A blocked domain event appears in statistics as a website block.
- A blocked explicit query appears in statistics as a search block.
- Events survive app restart through local persistence.
- If remote sync is enabled later, synced event behavior should be re-checked separately.

## Release Gate

The feature should not be considered release-ready until all of the following are true:

- Chrome and Firefox domain blocking work reliably.
- PureLock keyboard blocks explicit typed queries reliably.
- The app never overstates protection status.
- Opera Mini coverage is validated and documented with no ambiguity.
- Known limitations are written into the design and implementation docs.
