import { NativeModule, registerWebModule } from "expo";

import {
  BlockedAttempt,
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
      totalBlockedCount: 0,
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

  async startVpnService(): Promise<boolean> {
    return false;
  }

  async stopVpnService(): Promise<boolean> {
    return false;
  }

  async addBlockedDomain(_domain: string): Promise<boolean> {
    return false;
  }

  async removeBlockedDomain(_domain: string): Promise<boolean> {
    return false;
  }

  async listBlockedDomains(): Promise<string[]> {
    return [];
  }

  async listEffectiveBlocklist(): Promise<string[]> {
    return [];
  }

  async getBlockedAttempts(_limit?: number): Promise<BlockedAttempt[]> {
    return [];
  }

  async getTotalBlockedCount(): Promise<number> {
    return 0;
  }

  async clearBlockedAttempts(): Promise<boolean> {
    return false;
  }

  async addBlockedDohIp(_ip: string): Promise<boolean> {
    return false;
  }

  async removeBlockedDohIp(_ip: string): Promise<boolean> {
    return false;
  }

  async listBlockedDohIps(): Promise<string[]> {
    return [];
  }

  async getDohIpDropCount(): Promise<number> {
    return 0;
  }
}

export default registerWebModule(
  PureLockEnforcementModule,
  "PureLockEnforcement",
);
