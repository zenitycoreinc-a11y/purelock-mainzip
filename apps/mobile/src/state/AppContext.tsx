import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  AccountabilityPartner,
  addBlockEvent,
  clearStats,
  FocusSession,
  getAccountability,
  getFocusSession,
  getSettings,
  getStats,
  getStats as reloadStats,
  getStopProtection,
  ProtectionSettings,
  saveAccountability,
  saveFocusSession,
  saveSettings,
  saveStats,
  saveStopProtection,
  Statistics,
  StopProtectionState,
} from "@/services/storage";
import { getOrCreateInstallId } from "@/services/install-id";
import {
  DEFAULT_STOP_PROTECTION_STATE,
  getProtectionState,
} from "@/services/protection";
import {
  clearRemoteStats,
  createRemoteInvite,
  fetchRemoteSnapshot,
  isRemoteSyncConfigured,
  linkRemoteAccountabilityPartner,
  mergeRemoteSnapshot,
  pushRemoteBlockEvent,
  pushRemoteFocus,
  pushRemoteSettings,
  unlinkRemoteAccountabilityPartner,
} from "@/services/sync";
import {
  getSystemProtectionStatus,
  startVpnService,
  stopVpnService,
  syncSystemEnforcementSettings,
} from "@/features/system-enforcement/native";
import { incrementFocusSessions as storageIncrementFocusSessions } from "@/services/storage";

interface AppContextValue {
  settings: ProtectionSettings;
  stats: Statistics;
  focus: FocusSession;
  accountability: AccountabilityPartner;
  stopProtection: StopProtectionState;
  protectionActive: boolean;
  updateSettings: (s: Partial<ProtectionSettings>) => Promise<void>;
  refreshStats: () => Promise<void>;
  updateFocus: (f: Partial<FocusSession>) => Promise<void>;
  updateAccountability: (a: Partial<AccountabilityPartner>) => Promise<void>;
  createAccountabilityInvite: () => Promise<void>;
  linkAccountabilityPartner: (name: string, contact: string) => Promise<void>;
  unlinkAccountabilityPartner: () => Promise<void>;
  startStopProtection: (reason: string) => Promise<void>;
  cancelStopProtection: () => Promise<void>;
  logBlockEvent: (
    type: "website" | "search" | "image" | "app",
    item: string,
    reason: string,
  ) => Promise<void>;
  incrementFocusSessions: () => Promise<void>;
  clearAllStats: () => Promise<void>;
  loading: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function generateLocalInviteCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<ProtectionSettings>({
    dnsBlocking: true,
    keywordFiltering: true,
    imageDetection: true,
    appBlocking: true,
    safeBrowser: true,
    appearanceMode: "system",
  });
  const [stats, setStats] = useState<Statistics>({
    todayBlocked: 0,
    weekBlocked: 0,
    monthBlocked: 0,
    allTimeBlocked: 0,
    blockedWebsites: 0,
    blockedSearches: 0,
    filteredImages: 0,
    blockedApps: 0,
    interventions: 0,
    focusSessionsCompleted: 0,
    events: [],
    lastReset: new Date().toDateString(),
    currentStreak: 1,
    lastActiveDate: new Date().toDateString(),
  });
  const [focus, setFocus] = useState<FocusSession>({
    active: false,
    startTime: null,
    duration: 60,
    blockedApps: [],
  });
  const [accountability, setAccountability] = useState<AccountabilityPartner>({
    linked: false,
    name: "",
    contact: "",
    inviteCode: "",
    linkedAt: null,
  });
  const [stopProtection, setStopProtection] = useState<StopProtectionState>(
    DEFAULT_STOP_PROTECTION_STATE,
  );
  const [loading, setLoading] = useState(true);

  const { protectionActive } = getProtectionState({ stopProtection });

  const syncNativeSettings = useCallback(
    async (nextSettings: ProtectionSettings, isActive: boolean) => {
      await syncSystemEnforcementSettings({
        dnsBlocking: nextSettings.dnsBlocking && isActive,
        keywordFiltering: nextSettings.keywordFiltering && isActive,
        imageDetection: nextSettings.imageDetection && isActive,
        appBlocking: nextSettings.appBlocking && isActive,
        safeBrowser: nextSettings.safeBrowser && isActive,
      });

      if (isActive) {
        if (nextSettings.dnsBlocking) {
          await startVpnService();
        }
      } else {
        await stopVpnService();
      }
    },
    [],
  );

  const applyRemoteSnapshot = useCallback(
    async (
      snapshot: Awaited<ReturnType<typeof fetchRemoteSnapshot>>,
      persistLocally = false,
    ) => {
      if (!snapshot) {
        return;
      }

      const merged = mergeRemoteSnapshot(snapshot);

      setSettings(merged.settings);
      setStats(merged.stats);
      setFocus(merged.focus);
      setAccountability(merged.accountability);
      await syncNativeSettings(merged.settings, protectionActive);

      if (persistLocally) {
        await Promise.all([
          saveSettings(merged.settings),
          saveStats(merged.stats),
          saveFocusSession(merged.focus),
          saveAccountability(merged.accountability),
        ]);
      }
    },
    [syncNativeSettings],
  );

  const cancelStopProtection = useCallback(async () => {
    setStopProtection(DEFAULT_STOP_PROTECTION_STATE);
    await saveStopProtection(DEFAULT_STOP_PROTECTION_STATE);
  }, []);

  useEffect(() => {
    async function load() {
      const [nextSettings, nextStats, nextFocus, nextAccountability, nextStop] =
        await Promise.all([
          getSettings(),
          getStats(),
          getFocusSession(),
          getAccountability(),
          getStopProtection(),
        ]);

      const protectionState = getProtectionState({
        stopProtection: nextStop,
      });

      setSettings(nextSettings);
      setStats(nextStats);
      setFocus(nextFocus);
      setAccountability(nextAccountability);
      setStopProtection(protectionState.normalizedStopProtection);

      if (protectionState.pauseExpired) {
        await saveStopProtection(DEFAULT_STOP_PROTECTION_STATE);
      }

      await syncNativeSettings(nextSettings, protectionState.protectionActive);

      if (isRemoteSyncConfigured()) {
        try {
          const installId = await getOrCreateInstallId();
          const remoteSnapshot = await fetchRemoteSnapshot(installId);
          await applyRemoteSnapshot(remoteSnapshot, true);
        } catch {
          // Fall back to local state when the backend is unavailable.
        }
      }

      setLoading(false);
    }

    void load();
  }, [applyRemoteSnapshot]);

  useEffect(() => {
    if (!stopProtection.active) {
      return;
    }

    const protectionState = getProtectionState({ stopProtection });

    if (protectionState.pauseExpired) {
      void cancelStopProtection();
      return;
    }

    const timeout = setTimeout(() => {
      void cancelStopProtection();
    }, protectionState.remainingMs);

    return () => clearTimeout(timeout);
  }, [cancelStopProtection, stopProtection]);

  const updateSettings = useCallback(
    async (partial: Partial<ProtectionSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
      await syncNativeSettings(next, protectionActive);

      if (isRemoteSyncConfigured()) {
        try {
          const installId = await getOrCreateInstallId();
          const remoteSnapshot = await pushRemoteSettings(installId, partial);
          await applyRemoteSnapshot(remoteSnapshot, true);
        } catch {
          // Keep local-first behavior if sync fails.
        }
      }
    },
    [applyRemoteSnapshot, settings, syncNativeSettings],
  );

  const refreshStats = useCallback(async () => {
    if (isRemoteSyncConfigured()) {
      try {
        const installId = await getOrCreateInstallId();
        const remoteSnapshot = await fetchRemoteSnapshot(installId);
        await applyRemoteSnapshot(remoteSnapshot, true);
        return;
      } catch {
        // Fall back to local stats refresh.
      }
    }

    const nextStats = await reloadStats();
    setStats(nextStats);
  }, [applyRemoteSnapshot]);

  const updateFocus = useCallback(
    async (partial: Partial<FocusSession>) => {
      const next = { ...focus, ...partial };
      setFocus(next);
      await saveFocusSession(next);

      if (isRemoteSyncConfigured()) {
        try {
          const installId = await getOrCreateInstallId();
          const remoteSnapshot = await pushRemoteFocus(installId, partial);
          await applyRemoteSnapshot(remoteSnapshot, true);
        } catch {
          // Keep local-first behavior if sync fails.
        }
      }
    },
    [applyRemoteSnapshot, focus],
  );

  const updateAccountability = useCallback(
    async (partial: Partial<AccountabilityPartner>) => {
      const next = { ...accountability, ...partial };
      setAccountability(next);
      await saveAccountability(next);
    },
    [accountability],
  );

  const createAccountabilityInvite = useCallback(async () => {
    if (isRemoteSyncConfigured()) {
      try {
        const installId = await getOrCreateInstallId();
        const invite = await createRemoteInvite(installId);

        if (invite?.code) {
          const next: AccountabilityPartner = {
            linked: false,
            name: "",
            contact: "",
            inviteCode: invite.code,
            linkedAt: null,
          };
          setAccountability(next);
          await saveAccountability(next);
          return;
        }
      } catch {
        // Fall through to local invite generation when remote invite creation fails.
      }
    }

    const next: AccountabilityPartner = {
      linked: false,
      name: "",
      contact: "",
      inviteCode: generateLocalInviteCode(),
      linkedAt: null,
    };
    setAccountability(next);
    await saveAccountability(next);
  }, []);

  const linkAccountabilityPartner = useCallback(
    async (name: string, contact: string) => {
      const trimmedName = name.trim();
      const trimmedContact = contact.trim();

      if (!trimmedName || !trimmedContact) {
        throw new Error("Partner name and contact are required.");
      }

      if (isRemoteSyncConfigured()) {
        try {
          const installId = await getOrCreateInstallId();
          const remoteSnapshot = await linkRemoteAccountabilityPartner(installId, {
            name: trimmedName,
            contact: trimmedContact,
          });
          await applyRemoteSnapshot(remoteSnapshot, true);
          return;
        } catch {
          // Fall back to local linking behavior if remote sync fails.
        }
      }

      const next: AccountabilityPartner = {
        ...accountability,
        linked: true,
        name: trimmedName,
        contact: trimmedContact,
        linkedAt: Date.now(),
      };
      setAccountability(next);
      await saveAccountability(next);
    },
    [accountability, applyRemoteSnapshot],
  );

  const unlinkAccountabilityPartner = useCallback(async () => {
    if (isRemoteSyncConfigured()) {
      try {
        const installId = await getOrCreateInstallId();
        const remoteSnapshot = await unlinkRemoteAccountabilityPartner(installId);
        await applyRemoteSnapshot(remoteSnapshot, true);
        return;
      } catch {
        // Fall back to local unlink behavior if remote sync fails.
      }
    }

    const next: AccountabilityPartner = {
      linked: false,
      name: "",
      contact: "",
      inviteCode: "",
      linkedAt: null,
    };
    setAccountability(next);
    await saveAccountability(next);
  }, [applyRemoteSnapshot]);

  const startStopProtection = useCallback(async (reason: string) => {
    const next: StopProtectionState = {
      active: true,
      startedAt: Date.now(),
      reason,
    };
    setStopProtection(next);
    await saveStopProtection(next);
  }, []);

  const logBlockEvent = useCallback(
    async (
      type: "website" | "search" | "image" | "app",
      item: string,
      reason: string,
    ) => {
      await addBlockEvent({ type, item, reason });

      if (isRemoteSyncConfigured()) {
        try {
          const installId = await getOrCreateInstallId();
          const remoteSnapshot = await pushRemoteBlockEvent(installId, {
            type,
            item,
            reason,
          });
          await applyRemoteSnapshot(remoteSnapshot, true);
          return;
        } catch {
          // Fall back to local stat recomputation.
        }
      }

      await refreshStats();
    },
    [applyRemoteSnapshot, refreshStats],
  );

  const incrementFocusSessions = useCallback(async () => {
    await storageIncrementFocusSessions();
    await refreshStats();
  }, [refreshStats]);

  const clearAllStats = useCallback(async () => {
    if (isRemoteSyncConfigured()) {
      try {
        const installId = await getOrCreateInstallId();
        const remoteSnapshot = await clearRemoteStats(installId);
        await applyRemoteSnapshot(remoteSnapshot, true);
        return;
      } catch {
        // Fall back to local clear when remote reset fails.
      }
    }

    await clearStats();
    await refreshStats();
  }, [applyRemoteSnapshot, refreshStats]);

  return (
    <AppContext.Provider
      value={{
        settings,
        stats,
        focus,
        accountability,
        stopProtection,
        protectionActive,
        updateSettings,
        refreshStats,
        updateFocus,
        updateAccountability,
        createAccountabilityInvite,
        linkAccountabilityPartner,
        unlinkAccountabilityPartner,
        startStopProtection,
        cancelStopProtection,
        logBlockEvent,
        incrementFocusSessions,
        clearAllStats,
        loading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);

  if (!ctx) {
    throw new Error("useApp must be used within AppProvider");
  }

  return ctx;
}
