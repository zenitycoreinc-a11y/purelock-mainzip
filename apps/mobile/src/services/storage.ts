import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  SETTINGS: "purelock_settings",
  STATS: "purelock_stats",
  FOCUS: "purelock_focus",
  ACCOUNTABILITY: "purelock_accountability",
  ONBOARDING_DONE: "purelock_onboarding_done",
  STOP_PROTECTION: "purelock_stop_protection",
};

export interface ProtectionSettings {
  dnsBlocking: boolean;
  keywordFiltering: boolean;
  imageDetection: boolean;
  appBlocking: boolean;
  safeBrowser: boolean;
  appearanceMode: AppearanceMode;
}

export type AppearanceMode = "system" | "light" | "dark";

export interface BlockEvent {
  id: string;
  timestamp: number;
  type: "website" | "search" | "image" | "app";
  item: string;
  reason: string;
}

export interface Statistics {
  todayBlocked: number;
  weekBlocked: number;
  monthBlocked: number;
  allTimeBlocked: number;
  blockedWebsites: number;
  blockedSearches: number;
  filteredImages: number;
  blockedApps: number;
  interventions: number;
  focusSessionsCompleted: number;
  events: BlockEvent[];
  lastReset: string;
  currentStreak: number;
  lastActiveDate: string;
}

export interface FocusSession {
  active: boolean;
  startTime: number | null;
  duration: number;
  blockedApps: string[];
}

export interface AccountabilityPartner {
  linked: boolean;
  name: string;
  contact: string;
  inviteCode: string;
  linkedAt: number | null;
}

export interface StopProtectionState {
  active: boolean;
  startedAt: number | null;
  reason: string;
}

const DEFAULT_SETTINGS: ProtectionSettings = {
  dnsBlocking: true,
  keywordFiltering: true,
  imageDetection: true,
  appBlocking: true,
  safeBrowser: true,
  appearanceMode: "system",
};

const DEFAULT_STATS: Statistics = {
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
};

const DEFAULT_FOCUS: FocusSession = {
  active: false,
  startTime: null,
  duration: 60,
  blockedApps: [],
};

const DEFAULT_ACCOUNTABILITY: AccountabilityPartner = {
  linked: false,
  name: "",
  contact: "",
  inviteCode: "",
  linkedAt: null,
};

const DEFAULT_STOP: StopProtectionState = {
  active: false,
  startedAt: null,
  reason: "",
};

export async function getSettings(): Promise<ProtectionSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: ProtectionSettings): Promise<void> {
  await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(s));
}

export async function getStats(): Promise<Statistics> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.STATS);
    if (!raw) return DEFAULT_STATS;
    const parsed: Statistics = JSON.parse(raw);
    const today = new Date().toDateString();
    if (parsed.lastReset !== today) {
      parsed.todayBlocked = 0;
      parsed.blockedWebsites = 0;
      parsed.blockedSearches = 0;
      parsed.filteredImages = 0;
      parsed.blockedApps = 0;
      parsed.interventions = 0;
      parsed.lastReset = today;
      await AsyncStorage.setItem(KEYS.STATS, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return DEFAULT_STATS;
  }
}

export async function saveStats(s: Statistics): Promise<void> {
  await AsyncStorage.setItem(KEYS.STATS, JSON.stringify(s));
}

export async function addBlockEvent(event: Omit<BlockEvent, "id" | "timestamp">): Promise<void> {
  const stats = await getStats();
  const newEvent: BlockEvent = {
    ...event,
    id: Date.now().toString() + Math.random().toString(36).substring(2, 9),
    timestamp: Date.now(),
  };
  stats.events = [newEvent, ...stats.events].slice(0, 500);
  stats.allTimeBlocked++;
  stats.todayBlocked++;
  stats.weekBlocked++;
  stats.monthBlocked++;
  if (event.type === "website") stats.blockedWebsites++;
  if (event.type === "search") {
    stats.blockedSearches++;
    if (event.reason.includes("Live intercept")) {
      stats.interventions++;
    }
  }
  if (event.type === "image") stats.filteredImages++;
  if (event.type === "app") stats.blockedApps++;

  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  if (!stats.lastActiveDate || stats.lastActiveDate === today) {
    stats.currentStreak = stats.currentStreak || 1;
  } else if (stats.lastActiveDate === yesterday) {
    stats.currentStreak = (stats.currentStreak || 0) + 1;
  } else {
    stats.currentStreak = 1;
  }
  stats.lastActiveDate = today;

  await saveStats(stats);
}

export async function incrementFocusSessions(): Promise<void> {
  const stats = await getStats();
  stats.focusSessionsCompleted = (stats.focusSessionsCompleted || 0) + 1;
  await saveStats(stats);
}

export async function clearStats(): Promise<void> {
  await AsyncStorage.setItem(KEYS.STATS, JSON.stringify(DEFAULT_STATS));
}

export async function getFocusSession(): Promise<FocusSession> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.FOCUS);
    return raw ? { ...DEFAULT_FOCUS, ...JSON.parse(raw) } : DEFAULT_FOCUS;
  } catch {
    return DEFAULT_FOCUS;
  }
}

export async function saveFocusSession(f: FocusSession): Promise<void> {
  await AsyncStorage.setItem(KEYS.FOCUS, JSON.stringify(f));
}

export async function getAccountability(): Promise<AccountabilityPartner> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.ACCOUNTABILITY);
    return raw ? { ...DEFAULT_ACCOUNTABILITY, ...JSON.parse(raw) } : DEFAULT_ACCOUNTABILITY;
  } catch {
    return DEFAULT_ACCOUNTABILITY;
  }
}

export async function saveAccountability(a: AccountabilityPartner): Promise<void> {
  await AsyncStorage.setItem(KEYS.ACCOUNTABILITY, JSON.stringify(a));
}

export async function getStopProtection(): Promise<StopProtectionState> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.STOP_PROTECTION);
    return raw ? JSON.parse(raw) : DEFAULT_STOP;
  } catch {
    return DEFAULT_STOP;
  }
}

export async function saveStopProtection(s: StopProtectionState): Promise<void> {
  await AsyncStorage.setItem(KEYS.STOP_PROTECTION, JSON.stringify(s));
}

export async function isOnboardingDone(): Promise<boolean> {
  const val = await AsyncStorage.getItem(KEYS.ONBOARDING_DONE);
  return val === "true";
}

export async function setOnboardingDone(): Promise<void> {
  await AsyncStorage.setItem(KEYS.ONBOARDING_DONE, "true");
}

export {
  BLOCKED_DOMAINS,
  BLOCKED_KEYWORDS,
  isDomainBlocked,
  isKeywordBlocked,
  buildSafeSearchUrl,
} from "./filter";

export const BLOCKED_APPS = [
  "Tinder", "Bumble", "Grindr", "Hinge", "OkCupid", "Badoo",
  "OnlyFans", "ManyVids", "FanCentro",
];
