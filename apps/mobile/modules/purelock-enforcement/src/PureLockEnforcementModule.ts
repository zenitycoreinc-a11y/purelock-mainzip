import { NativeModule, requireNativeModule } from "expo";

import {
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
}

export default requireNativeModule<PureLockEnforcementModule>(
  "PureLockEnforcement",
);
