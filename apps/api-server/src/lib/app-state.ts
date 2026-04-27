import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

import {
  accountabilityInvitesTable,
  appStateTable,
  blockEventsTable,
  installsTable,
} from "@workspace/db/schema";

export type AppearanceMode = "system" | "light" | "dark";

export interface ProtectionSettings {
  dnsBlocking: boolean;
  keywordFiltering: boolean;
  imageDetection: boolean;
  appBlocking: boolean;
  safeBrowser: boolean;
  appearanceMode: AppearanceMode;
}

export interface FocusSession {
  active: boolean;
  startTime: number | null;
  duration: number;
  blockedApps: string[];
}

export interface AccountabilityState {
  linked: boolean;
  name: string;
  contact: string;
  inviteCode: string;
  linkedAt: number | null;
}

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

export interface AppStateRecord {
  installId: string;
  settings: ProtectionSettings;
  focus: FocusSession;
  accountability: AccountabilityState;
  stats: Statistics;
}

export interface CreateBlockEventInput {
  type: BlockEvent["type"];
  item: string;
  reason: string;
}

export interface LinkAccountabilityPartnerInput {
  name: string;
  contact: string;
}

export interface AppStateService {
  getState(installId: string): Promise<AppStateRecord>;
  updateSettings(
    installId: string,
    partial: Partial<ProtectionSettings>,
  ): Promise<AppStateRecord>;
  updateFocus(
    installId: string,
    partial: Partial<FocusSession>,
  ): Promise<AppStateRecord>;
  recordBlockEvent(
    installId: string,
    input: CreateBlockEventInput,
  ): Promise<AppStateRecord>;
  createInvite(installId: string): Promise<{ installId: string; code: string }>;
  linkAccountabilityPartner(
    installId: string,
    input: LinkAccountabilityPartnerInput,
  ): Promise<AppStateRecord>;
  unlinkAccountabilityPartner(installId: string): Promise<AppStateRecord>;
  resetStats(installId: string): Promise<AppStateRecord>;
}

export interface CreateAppStateServiceOptions {
  persistence?: "auto" | "memory" | "database";
}

export type AppStateInputErrorCode =
  | "missing_invite_code"
  | "invalid_partner_details";

export class AppStateInputError extends Error {
  readonly code: AppStateInputErrorCode;

  constructor(message: string, code: AppStateInputErrorCode) {
    super(message);
    this.code = code;
    this.name = "AppStateInputError";
  }
}

type DatabaseModule = typeof import("@workspace/db");
type DatabaseClient = DatabaseModule["db"];

const DEFAULT_SETTINGS: ProtectionSettings = {
  dnsBlocking: true,
  keywordFiltering: true,
  imageDetection: true,
  appBlocking: true,
  safeBrowser: true,
  appearanceMode: "system",
};

const DEFAULT_FOCUS: FocusSession = {
  active: false,
  startTime: null,
  duration: 60,
  blockedApps: [],
};

const DEFAULT_ACCOUNTABILITY: AccountabilityState = {
  linked: false,
  name: "",
  contact: "",
  inviteCode: "",
  linkedAt: null,
};

function createDefaultStats(): Statistics {
  const today = new Date().toDateString();

  return {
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
    lastReset: today,
    currentStreak: 1,
    lastActiveDate: today,
  };
}

function createDefaultState(installId: string): AppStateRecord {
  return {
    installId,
    settings: { ...DEFAULT_SETTINGS },
    focus: { ...DEFAULT_FOCUS },
    accountability: { ...DEFAULT_ACCOUNTABILITY },
    stats: createDefaultStats(),
  };
}

function cloneState(state: AppStateRecord): AppStateRecord {
  return {
    installId: state.installId,
    settings: { ...state.settings },
    focus: {
      ...state.focus,
      blockedApps: [...state.focus.blockedApps],
    },
    accountability: { ...state.accountability },
    stats: {
      ...state.stats,
      events: state.stats.events.map((event) => ({ ...event })),
    },
  };
}

function generateCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function normalizeDailyStats(stats: Statistics) {
  const today = new Date().toDateString();
  let changed = false;

  if (stats.lastReset !== today) {
    stats.todayBlocked = 0;
    stats.blockedWebsites = 0;
    stats.blockedSearches = 0;
    stats.filteredImages = 0;
    stats.blockedApps = 0;
    stats.interventions = 0;
    stats.lastReset = today;
    changed = true;
  }

  return changed;
}

function updateStreak(stats: Statistics) {
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();

  if (!stats.lastActiveDate || stats.lastActiveDate === today) {
    stats.currentStreak = stats.currentStreak || 1;
  } else if (stats.lastActiveDate === yesterday) {
    stats.currentStreak = (stats.currentStreak || 0) + 1;
  } else {
    stats.currentStreak = 1;
  }

  stats.lastActiveDate = today;
}

function isSearchIntervention(event: CreateBlockEventInput) {
  return event.type === "search" && /live intercept/i.test(event.reason);
}

function didCompleteFocusSession(previous: FocusSession, next: FocusSession) {
  if (!previous.active || next.active) {
    return false;
  }

  if (typeof previous.startTime !== "number" || previous.duration <= 0) {
    return false;
  }

  const elapsed = Date.now() - previous.startTime;
  return elapsed >= previous.duration * 60_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function coerceSettings(value: unknown): ProtectionSettings {
  const raw = isRecord(value) ? value : {};

  return {
    dnsBlocking:
      typeof raw.dnsBlocking === "boolean"
        ? raw.dnsBlocking
        : DEFAULT_SETTINGS.dnsBlocking,
    keywordFiltering:
      typeof raw.keywordFiltering === "boolean"
        ? raw.keywordFiltering
        : DEFAULT_SETTINGS.keywordFiltering,
    imageDetection:
      typeof raw.imageDetection === "boolean"
        ? raw.imageDetection
        : DEFAULT_SETTINGS.imageDetection,
    appBlocking:
      typeof raw.appBlocking === "boolean"
        ? raw.appBlocking
        : DEFAULT_SETTINGS.appBlocking,
    safeBrowser:
      typeof raw.safeBrowser === "boolean"
        ? raw.safeBrowser
        : DEFAULT_SETTINGS.safeBrowser,
    appearanceMode:
      raw.appearanceMode === "light" ||
      raw.appearanceMode === "dark" ||
      raw.appearanceMode === "system"
        ? raw.appearanceMode
        : DEFAULT_SETTINGS.appearanceMode,
  };
}

function coerceFocus(value: unknown): FocusSession {
  const raw = isRecord(value) ? value : {};

  return {
    active: typeof raw.active === "boolean" ? raw.active : DEFAULT_FOCUS.active,
    startTime:
      typeof raw.startTime === "number" || raw.startTime === null
        ? raw.startTime
        : DEFAULT_FOCUS.startTime,
    duration:
      typeof raw.duration === "number" ? raw.duration : DEFAULT_FOCUS.duration,
    blockedApps: Array.isArray(raw.blockedApps)
      ? raw.blockedApps.filter((entry): entry is string => typeof entry === "string")
      : [...DEFAULT_FOCUS.blockedApps],
  };
}

function coerceAccountability(value: unknown): AccountabilityState {
  const raw = isRecord(value) ? value : {};

  return {
    linked:
      typeof raw.linked === "boolean" ? raw.linked : DEFAULT_ACCOUNTABILITY.linked,
    name: typeof raw.name === "string" ? raw.name : DEFAULT_ACCOUNTABILITY.name,
    contact:
      typeof raw.contact === "string"
        ? raw.contact
        : DEFAULT_ACCOUNTABILITY.contact,
    inviteCode:
      typeof raw.inviteCode === "string"
        ? raw.inviteCode
        : DEFAULT_ACCOUNTABILITY.inviteCode,
    linkedAt:
      typeof raw.linkedAt === "number" || raw.linkedAt === null
        ? raw.linkedAt
        : DEFAULT_ACCOUNTABILITY.linkedAt,
  };
}

function coerceEvents(value: unknown): BlockEvent[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const coerceType = (type: unknown): BlockEvent["type"] => {
    if (
      type === "website" ||
      type === "search" ||
      type === "image" ||
      type === "app"
    ) {
      return type;
    }

    return "website";
  };

  return value
    .filter(isRecord)
    .map((event) => ({
      id: typeof event.id === "string" ? event.id : randomUUID(),
      timestamp:
        typeof event.timestamp === "number" ? event.timestamp : Date.now(),
      type: coerceType(event.type),
      item: typeof event.item === "string" ? event.item : "",
      reason: typeof event.reason === "string" ? event.reason : "",
    }))
    .filter((event) => event.item.length > 0 && event.reason.length > 0);
}

function coerceStats(value: unknown): Statistics {
  const raw = isRecord(value) ? value : {};
  const stats: Statistics = {
    todayBlocked:
      typeof raw.todayBlocked === "number" ? raw.todayBlocked : 0,
    weekBlocked: typeof raw.weekBlocked === "number" ? raw.weekBlocked : 0,
    monthBlocked: typeof raw.monthBlocked === "number" ? raw.monthBlocked : 0,
    allTimeBlocked:
      typeof raw.allTimeBlocked === "number" ? raw.allTimeBlocked : 0,
    blockedWebsites:
      typeof raw.blockedWebsites === "number" ? raw.blockedWebsites : 0,
    blockedSearches:
      typeof raw.blockedSearches === "number" ? raw.blockedSearches : 0,
    filteredImages:
      typeof raw.filteredImages === "number" ? raw.filteredImages : 0,
    blockedApps: typeof raw.blockedApps === "number" ? raw.blockedApps : 0,
    interventions:
      typeof raw.interventions === "number" ? raw.interventions : 0,
    focusSessionsCompleted:
      typeof raw.focusSessionsCompleted === "number"
        ? raw.focusSessionsCompleted
        : 0,
    events: coerceEvents(raw.events),
    lastReset:
      typeof raw.lastReset === "string"
        ? raw.lastReset
        : createDefaultStats().lastReset,
    currentStreak:
      typeof raw.currentStreak === "number" ? raw.currentStreak : 1,
    lastActiveDate:
      typeof raw.lastActiveDate === "string"
        ? raw.lastActiveDate
        : createDefaultStats().lastActiveDate,
  };

  normalizeDailyStats(stats);
  return stats;
}

function toAppStateRecord(
  installId: string,
  row: {
    settings: unknown;
    focus: unknown;
    accountability: unknown;
    stats: unknown;
  },
): AppStateRecord {
  return {
    installId,
    settings: coerceSettings(row.settings),
    focus: coerceFocus(row.focus),
    accountability: coerceAccountability(row.accountability),
    stats: coerceStats(row.stats),
  };
}

function hasDatabaseUrl() {
  return typeof process.env.DATABASE_URL === "string" &&
    process.env.DATABASE_URL.trim().length > 0;
}

function linkAccountabilityState(
  current: AccountabilityState,
  input: LinkAccountabilityPartnerInput,
): AccountabilityState {
  const inviteCode = current.inviteCode.trim();

  if (!inviteCode) {
    throw new AppStateInputError(
      "An invite code must be generated before linking a partner.",
      "missing_invite_code",
    );
  }

  const name = input.name.trim();
  const contact = input.contact.trim();

  if (!name || !contact) {
    throw new AppStateInputError(
      "Partner name and contact are required.",
      "invalid_partner_details",
    );
  }

  return {
    linked: true,
    name,
    contact,
    inviteCode,
    linkedAt: Date.now(),
  };
}

function createMemoryAppStateService(): AppStateService {
  const installs = new Map<string, AppStateRecord>();

  const getOrCreate = (installId: string) => {
    const existing = installs.get(installId);

    if (existing) {
      normalizeDailyStats(existing.stats);
      return existing;
    }

    const created = createDefaultState(installId);
    installs.set(installId, created);
    return created;
  };

  return {
    async getState(installId) {
      return cloneState(getOrCreate(installId));
    },
    async updateSettings(installId, partial) {
      const state = getOrCreate(installId);
      state.settings = { ...state.settings, ...partial };
      return cloneState(state);
    },
    async updateFocus(installId, partial) {
      const state = getOrCreate(installId);
      const nextFocus: FocusSession = {
        ...state.focus,
        ...partial,
        blockedApps: partial.blockedApps
          ? [...partial.blockedApps]
          : [...state.focus.blockedApps],
      };
      const completedSession = didCompleteFocusSession(state.focus, nextFocus);
      state.focus = nextFocus;

      if (completedSession) {
        state.stats.focusSessionsCompleted += 1;
      }

      return cloneState(state);
    },
    async recordBlockEvent(installId, input) {
      const state = getOrCreate(installId);
      const event: BlockEvent = {
        ...input,
        id: randomUUID(),
        timestamp: Date.now(),
      };

      normalizeDailyStats(state.stats);
      state.stats.events = [event, ...state.stats.events].slice(0, 500);
      state.stats.allTimeBlocked += 1;
      state.stats.todayBlocked += 1;
      state.stats.weekBlocked += 1;
      state.stats.monthBlocked += 1;

      if (event.type === "website") state.stats.blockedWebsites += 1;
      if (event.type === "search") state.stats.blockedSearches += 1;
      if (event.type === "image") state.stats.filteredImages += 1;
      if (event.type === "app") state.stats.blockedApps += 1;
      if (isSearchIntervention(event)) state.stats.interventions += 1;

      updateStreak(state.stats);

      return cloneState(state);
    },
    async createInvite(installId) {
      const state = getOrCreate(installId);
      const code = generateCode();
      state.accountability = {
        ...DEFAULT_ACCOUNTABILITY,
        inviteCode: code,
      };

      return { installId, code };
    },
    async linkAccountabilityPartner(installId, input) {
      const state = getOrCreate(installId);
      state.accountability = linkAccountabilityState(state.accountability, input);
      return cloneState(state);
    },
    async unlinkAccountabilityPartner(installId) {
      const state = getOrCreate(installId);
      state.accountability = { ...DEFAULT_ACCOUNTABILITY };
      return cloneState(state);
    },
    async resetStats(installId) {
      const state = getOrCreate(installId);
      state.stats = createDefaultStats();
      return cloneState(state);
    },
  };
}

async function loadDatabase(): Promise<DatabaseClient> {
  const module = await import("@workspace/db");
  return module.db;
}

async function ensureInstall(db: DatabaseClient, installId: string) {
  const now = new Date();

  await db.insert(installsTable).values({
    installId,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: installsTable.installId,
    set: { updatedAt: now },
  });
}

async function upsertState(db: DatabaseClient, state: AppStateRecord) {
  const now = new Date();

  await db.insert(appStateTable).values({
    installId: state.installId,
    settings: state.settings,
    focus: state.focus,
    accountability: state.accountability,
    stats: state.stats,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: appStateTable.installId,
    set: {
      settings: state.settings,
      focus: state.focus,
      accountability: state.accountability,
      stats: state.stats,
      updatedAt: now,
    },
  });
}

async function readStoredState(
  db: DatabaseClient,
  installId: string,
): Promise<AppStateRecord> {
  await ensureInstall(db, installId);

  const rows = await db
    .select()
    .from(appStateTable)
    .where(eq(appStateTable.installId, installId))
    .limit(1);

  const row = rows[0];

  if (!row) {
    const created = createDefaultState(installId);
    await upsertState(db, created);
    return created;
  }

  const state = toAppStateRecord(installId, row);
  const statsChanged = normalizeDailyStats(state.stats);

  if (statsChanged) {
    await upsertState(db, state);
  }

  return state;
}

function isUniqueViolation(error: unknown) {
  return isRecord(error) && error.code === "23505";
}

function createDatabaseAppStateService(db: DatabaseClient): AppStateService {
  return {
    async getState(installId) {
      return cloneState(await readStoredState(db, installId));
    },
    async updateSettings(installId, partial) {
      const state = await readStoredState(db, installId);
      state.settings = { ...state.settings, ...partial };
      await upsertState(db, state);
      return cloneState(state);
    },
    async updateFocus(installId, partial) {
      const state = await readStoredState(db, installId);
      const nextFocus: FocusSession = {
        ...state.focus,
        ...partial,
        blockedApps: partial.blockedApps
          ? [...partial.blockedApps]
          : [...state.focus.blockedApps],
      };
      const completedSession = didCompleteFocusSession(state.focus, nextFocus);
      state.focus = nextFocus;

      if (completedSession) {
        state.stats.focusSessionsCompleted += 1;
      }

      await upsertState(db, state);
      return cloneState(state);
    },
    async recordBlockEvent(installId, input) {
      const state = await readStoredState(db, installId);
      const event: BlockEvent = {
        ...input,
        id: randomUUID(),
        timestamp: Date.now(),
      };

      normalizeDailyStats(state.stats);
      state.stats.events = [event, ...state.stats.events].slice(0, 500);
      state.stats.allTimeBlocked += 1;
      state.stats.todayBlocked += 1;
      state.stats.weekBlocked += 1;
      state.stats.monthBlocked += 1;

      if (event.type === "website") state.stats.blockedWebsites += 1;
      if (event.type === "search") state.stats.blockedSearches += 1;
      if (event.type === "image") state.stats.filteredImages += 1;
      if (event.type === "app") state.stats.blockedApps += 1;
      if (isSearchIntervention(event)) state.stats.interventions += 1;

      updateStreak(state.stats);

      await db.transaction(async (tx) => {
        const executor = tx as unknown as DatabaseClient;
        await ensureInstall(executor, installId);
        await executor.insert(blockEventsTable).values({
          id: event.id,
          installId,
          eventType: event.type,
          item: event.item,
          reason: event.reason,
          occurredAt: new Date(event.timestamp),
        });
        await upsertState(executor, state);
      });

      return cloneState(state);
    },
    async createInvite(installId) {
      const state = await readStoredState(db, installId);

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = generateCode();

        try {
          await db.transaction(async (tx) => {
            const executor = tx as unknown as DatabaseClient;
            await ensureInstall(executor, installId);
            await executor.insert(accountabilityInvitesTable).values({
              ownerInstallId: installId,
              code,
            });
            state.accountability = {
              ...DEFAULT_ACCOUNTABILITY,
              inviteCode: code,
            };
            await upsertState(executor, state);
          });

          return { installId, code };
        } catch (error) {
          if (!isUniqueViolation(error) || attempt === 4) {
            throw error;
          }
        }
      }

      throw new Error("Unable to generate accountability invite");
    },
    async linkAccountabilityPartner(installId, input) {
      const state = await readStoredState(db, installId);
      const linkedAccountability = linkAccountabilityState(
        state.accountability,
        input,
      );

      state.accountability = linkedAccountability;

      await db.transaction(async (tx) => {
        const executor = tx as unknown as DatabaseClient;
        await ensureInstall(executor, installId);
        await executor
          .update(accountabilityInvitesTable)
          .set({
            partnerName: linkedAccountability.name,
            partnerContact: linkedAccountability.contact,
            linkedAt: new Date(linkedAccountability.linkedAt!),
            usageCount: 1,
          })
          .where(
            and(
              eq(accountabilityInvitesTable.ownerInstallId, installId),
              eq(accountabilityInvitesTable.code, linkedAccountability.inviteCode),
            ),
          );
        await upsertState(executor, state);
      });

      return cloneState(state);
    },
    async unlinkAccountabilityPartner(installId) {
      const state = await readStoredState(db, installId);
      state.accountability = { ...DEFAULT_ACCOUNTABILITY };
      await upsertState(db, state);
      return cloneState(state);
    },
    async resetStats(installId) {
      const state = await readStoredState(db, installId);
      state.stats = createDefaultStats();

      await db.transaction(async (tx) => {
        const executor = tx as unknown as DatabaseClient;
        await ensureInstall(executor, installId);
        await executor
          .delete(blockEventsTable)
          .where(eq(blockEventsTable.installId, installId));
        await upsertState(executor, state);
      });

      return cloneState(state);
    },
  };
}

export async function createAppStateService(
  options: CreateAppStateServiceOptions = {},
): Promise<AppStateService> {
  const persistence = options.persistence ?? "auto";

  if (persistence === "memory") {
    return createMemoryAppStateService();
  }

  if (!hasDatabaseUrl()) {
    if (persistence === "database") {
      throw new Error("DATABASE_URL is required for database persistence");
    }

    return createMemoryAppStateService();
  }

  const db = await loadDatabase();
  return createDatabaseAppStateService(db);
}
