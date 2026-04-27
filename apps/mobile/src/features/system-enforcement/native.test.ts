import test from "node:test";
import assert from "node:assert/strict";

import {
  describeSystemProtectionStatus,
  getSystemProtectionChecklist,
} from "./status";

test("describeSystemProtectionStatus flags unsupported platforms", () => {
  assert.equal(
    describeSystemProtectionStatus({
      platformSupported: false,
      nativeModuleReady: false,
      vpnConsentGranted: false,
      vpnSettingsAvailable: false,
      keyboardSettingsAvailable: false,
      inputMethodPickerAvailable: false,
      accessibilityServiceEnabled: false,
      vpnServiceRunning: false,
    }),
    "Requires an Android build with native protection services.",
  );
});

test("getSystemProtectionChecklist highlights vpn and keyboard setup", () => {
  assert.deepEqual(
    getSystemProtectionChecklist({
      platformSupported: true,
      nativeModuleReady: true,
      vpnConsentGranted: false,
      vpnSettingsAvailable: true,
      keyboardSettingsAvailable: true,
      inputMethodPickerAvailable: true,
      accessibilityServiceEnabled: false,
      vpnServiceRunning: false,
    }),
    [
      "Grant VPN access in Android settings.",
      "Enable the PureLock Accessibility Service in Android settings.",
      "Enable the PureLock keyboard in Android input settings.",
      "Switch the active keyboard to PureLock before protected searches.",
    ],
  );
});

test("getSystemProtectionChecklist falls back to availability summary", () => {
  assert.deepEqual(
    getSystemProtectionChecklist({
      platformSupported: true,
      nativeModuleReady: true,
      vpnConsentGranted: true,
      vpnSettingsAvailable: true,
      keyboardSettingsAvailable: false,
      inputMethodPickerAvailable: false,
      accessibilityServiceEnabled: true,
      vpnServiceRunning: true,
    }),
    ["Native setup entry points are available and device-wide interception is ready."],
  );
});
