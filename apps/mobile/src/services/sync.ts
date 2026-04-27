import type {
  AccountabilityPartner,
  FocusSession,
  ProtectionSettings,
  Statistics,
} from "@/services/storage";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

export interface RemoteAppState {
  installId: string;
  settings: ProtectionSettings;
  focus: FocusSession;
  accountability: AccountabilityPartner;
  stats: Statistics;
}

export interface RemoteBlockEventInput {
  type: "website" | "search" | "image" | "app";
  item: string;
  reason: string;
}

export interface RemoteLinkPartnerInput {
  name: string;
  contact: string;
}

export interface RemoteInviteCode {
  installId: string;
  code: string;
}

export function isRemoteSyncConfigured(baseUrl = API_BASE_URL): boolean {
  return typeof baseUrl === "string" && baseUrl.trim().length > 0;
}

export function buildInstallHeaders(installId: string) {
  return {
    "x-install-id": installId,
  };
}

function getConfiguredBaseUrl() {
  if (!isRemoteSyncConfigured()) {
    return null;
  }

  return API_BASE_URL!.trim().replace(/\/+$/, "");
}

export function mergeRemoteSnapshot(snapshot: RemoteAppState) {
  return {
    settings: snapshot.settings,
    focus: snapshot.focus,
    accountability: snapshot.accountability,
    stats: snapshot.stats,
  };
}

async function fetchRemoteJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  const baseUrl = getConfiguredBaseUrl();

  if (!baseUrl) {
    return null;
  }

  const response = await fetch(`${baseUrl}${path}`, init);

  if (!response.ok) {
    throw new Error(`Remote sync failed: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<T>;
}

export async function fetchRemoteSnapshot(
  installId: string,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/state", {
    headers: buildInstallHeaders(installId),
  });
}

export async function pushRemoteSettings(
  installId: string,
  patch: Partial<ProtectionSettings>,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/state/settings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...buildInstallHeaders(installId),
    },
    body: JSON.stringify(patch),
  });
}

export async function pushRemoteFocus(
  installId: string,
  patch: Partial<FocusSession>,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/state/focus", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...buildInstallHeaders(installId),
    },
    body: JSON.stringify(patch),
  });
}

export async function clearRemoteStats(
  installId: string,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/state/stats/reset", {
    method: "POST",
    headers: buildInstallHeaders(installId),
  });
}

export async function pushRemoteBlockEvent(
  installId: string,
  event: RemoteBlockEventInput,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/events/block", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildInstallHeaders(installId),
    },
    body: JSON.stringify(event),
  });
}

export async function createRemoteInvite(
  installId: string,
): Promise<RemoteInviteCode | null> {
  return fetchRemoteJson<RemoteInviteCode>("/api/accountability/invite", {
    method: "POST",
    headers: buildInstallHeaders(installId),
  });
}

export async function linkRemoteAccountabilityPartner(
  installId: string,
  partner: RemoteLinkPartnerInput,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/accountability/link", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildInstallHeaders(installId),
    },
    body: JSON.stringify(partner),
  });
}

export async function unlinkRemoteAccountabilityPartner(
  installId: string,
): Promise<RemoteAppState | null> {
  return fetchRemoteJson<RemoteAppState>("/api/accountability/unlink", {
    method: "POST",
    headers: buildInstallHeaders(installId),
  });
}
