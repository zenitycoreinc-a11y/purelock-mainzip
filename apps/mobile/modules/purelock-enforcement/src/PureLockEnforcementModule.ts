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

  // DoH (DNS-over-HTTPS) IP-level mitigations.
  addBlockedDohIp(ip: string): Promise<boolean>;
  removeBlockedDohIp(ip: string): Promise<boolean>;
  listBlockedDohIps(): Promise<string[]>;
  getDohIpDropCount(): Promise<number>;
}

export default requireNativeModule<PureLockEnforcementModule>(
  "PureLockEnforcement",
);
