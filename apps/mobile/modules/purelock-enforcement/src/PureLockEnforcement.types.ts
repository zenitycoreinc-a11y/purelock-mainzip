export type SystemProtectionStatus = {
  platformSupported: boolean;
  nativeModuleReady: boolean;
  vpnConsentGranted: boolean;
  vpnSettingsAvailable: boolean;
  keyboardSettingsAvailable: boolean;
  inputMethodPickerAvailable: boolean;
  accessibilityServiceEnabled: boolean;
  vpnServiceRunning: boolean;
  totalBlockedCount?: number;
};

export type NativeEnforcementSettings = {
  dnsBlocking: boolean;
  keywordFiltering: boolean;
  imageDetection: boolean;
  appBlocking: boolean;
  safeBrowser: boolean;
};

export type BlockedAttempt = {
  domain: string;
  matchedRule: string;
  timestampMs: number;
  sourceUid: number;
};

export type PureLockEnforcementModuleEvents = {
  onStatusChanged: (params: SystemProtectionStatus) => void;
  onDomainBlocked: (params: BlockedAttempt) => void;
};

export type PureLockEnforcementViewProps = {
  url: string;
  onLoad: (event: { nativeEvent: { url: string } }) => void;
  style?: unknown;
};
