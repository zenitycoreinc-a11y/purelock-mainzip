import { Platform } from "react-native";

import type {
  NativeEnforcementSettings,
  SystemProtectionStatus,
} from "../../../modules/purelock-enforcement";
import { UNSUPPORTED_SYSTEM_PROTECTION_STATUS } from "./status";

type NativeBridge = {
  getEnforcementStatus: () => Promise<SystemProtectionStatus>;
  syncEnforcementSettings: (
    settings: NativeEnforcementSettings,
  ) => Promise<boolean>;
  openVpnSettings: () => Promise<boolean>;
  openKeyboardSettings: () => Promise<boolean>;
  openInputMethodPicker: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  startVpnService: () => Promise<boolean>;
  stopVpnService: () => Promise<boolean>;
};

function getNativeBridge(): NativeBridge | null {
  if (Platform.OS !== "android") {
    return null;
  }

  try {
    return require("../../../modules/purelock-enforcement").default as NativeBridge;
  } catch {
    return null;
  }
}

export async function getSystemProtectionStatus(): Promise<SystemProtectionStatus> {
  const nativeBridge = getNativeBridge();

  if (!nativeBridge) {
    return UNSUPPORTED_SYSTEM_PROTECTION_STATUS;
  }

  try {
    return await nativeBridge.getEnforcementStatus();
  } catch {
    return UNSUPPORTED_SYSTEM_PROTECTION_STATUS;
  }
}

export async function syncSystemEnforcementSettings(
  settings: NativeEnforcementSettings,
): Promise<boolean> {
  const nativeBridge = getNativeBridge();

  if (!nativeBridge) {
    return false;
  }

  try {
    return await nativeBridge.syncEnforcementSettings(settings);
  } catch {
    return false;
  }
}

export async function openVpnSettings(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.openVpnSettings() : false;
}

export async function openKeyboardSettings(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.openKeyboardSettings() : false;
}

export async function openInputMethodPicker(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.openInputMethodPicker() : false;
}

export async function openAccessibilitySettings(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.openAccessibilitySettings() : false;
}

export async function startVpnService(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.startVpnService() : false;
}

export async function stopVpnService(): Promise<boolean> {
  const nativeBridge = getNativeBridge();
  return nativeBridge ? nativeBridge.stopVpnService() : false;
}
