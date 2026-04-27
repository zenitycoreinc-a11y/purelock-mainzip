import { NativeModule, registerWebModule } from "expo";

import {
  NativeEnforcementSettings,
  PureLockEnforcementModuleEvents,
  SystemProtectionStatus,
} from "./PureLockEnforcement.types";

class PureLockEnforcementModule extends NativeModule<PureLockEnforcementModuleEvents> {
  async getEnforcementStatus(): Promise<SystemProtectionStatus> {
    return {
      platformSupported: false,
      nativeModuleReady: false,
      vpnConsentGranted: false,
      vpnSettingsAvailable: false,
      keyboardSettingsAvailable: false,
      inputMethodPickerAvailable: false,
      accessibilityServiceEnabled: false,
      vpnServiceRunning: false,
    };
  }

  async syncEnforcementSettings(_settings: NativeEnforcementSettings): Promise<boolean> {
    return false;
  }

  async openVpnSettings(): Promise<boolean> {
    return false;
  }

  async openKeyboardSettings(): Promise<boolean> {
    return false;
  }

  async openInputMethodPicker(): Promise<boolean> {
    return false;
  }

  async openAccessibilitySettings(): Promise<boolean> {
    return false;
  }
}

export default registerWebModule(
  PureLockEnforcementModule,
  "PureLockEnforcement",
);
