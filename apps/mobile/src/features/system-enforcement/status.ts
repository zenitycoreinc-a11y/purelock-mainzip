import type { SystemProtectionStatus } from "../../../modules/purelock-enforcement";

export const UNSUPPORTED_SYSTEM_PROTECTION_STATUS: SystemProtectionStatus = {
  platformSupported: false,
  nativeModuleReady: false,
  vpnConsentGranted: false,
  vpnSettingsAvailable: false,
  keyboardSettingsAvailable: false,
  inputMethodPickerAvailable: false,
  accessibilityServiceEnabled: false,
  vpnServiceRunning: false,
};

export function describeSystemProtectionStatus(
  status: SystemProtectionStatus,
): string {
  if (!status.platformSupported) {
    return "Requires an Android build with native protection services.";
  }

  if (!status.vpnConsentGranted) {
    return "VPN permission required for network-level blocking.";
  }

  if (!status.vpnServiceRunning) {
      return "VPN is configured but not currently running.";
  }

  if (!status.accessibilityServiceEnabled) {
    return "Accessibility service is required for browser interception.";
  }

  return "All system-level protection layers are active and monitoring.";
}

export function getSystemProtectionChecklist(
  status: SystemProtectionStatus,
): string[] {
  if (!status.platformSupported) {
    return ["Install an Android build to enable VPN and keyboard enforcement."];
  }

  const steps: string[] = [];

  if (!status.vpnConsentGranted) {
    steps.push("Grant VPN access in Android settings.");
  }

  if (!status.accessibilityServiceEnabled) {
    steps.push("Enable the PureLock Accessibility Service in Android settings.");
  }

  if (status.keyboardSettingsAvailable) {
    steps.push("Enable the PureLock keyboard in Android input settings.");
  }

  if (status.inputMethodPickerAvailable) {
    steps.push("Switch the active keyboard to PureLock before protected searches.");
  }

  if (steps.length === 0) {
    steps.push("Native setup entry points are available and device-wide interception is ready.");
  }

  return steps;
}
