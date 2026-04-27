import { NativeModule, requireNativeModule } from "expo";

import {
  BlockedAttempt,
  NativeEnforcementSettings,
  PureLockEnforcementModuleEvents,
  SystemProtectionStatus,
} from "./PureLockEnforcement.types";

declare class PureLockEnforcementModule extends NativeModule<PureLockEnforcementModuleEvents> {
  getEnforcementStatus(): Promise<SystemProtectionStatus>;
  syncEnforcementSettings(settings: NativeEnforcementSettings): Promise<boolean>;
  openVpnSettings(): Promise<boolean>;
  openKeyboardSettings(): Promise<boolean>;
  openInputMethodPicker(): Promise<boolean>;
  openAccessibilitySettings(): Promise<boolean>;
  startVpnService(): Promise<boolean>;
  stopVpnService(): Promise<boolean>;

  // Dynamic blocklist management.
  addBlockedDomain(domain: string): Promise<boolean>;
  removeBlockedDomain(domain: string): Promise<boolean>;
  listBlockedDomains(): Promise<string[]>;
  listEffectiveBlocklist(): Promise<string[]>;

  // Block-attempt log for the UI.
  getBlockedAttempts(limit?: number): Promise<BlockedAttempt[]>;
  getTotalBlockedCount(): Promise<number>;
  clearBlockedAttempts(): Promise<boolean>;
}

export default requireNativeModule<PureLockEnforcementModule>(
  "PureLockEnforcement",
);
