import { createInsertSchema } from "drizzle-zod";
import {
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { z } from "zod";

export const installsTable = pgTable("installs", {
  id: uuid("id").defaultRandom().primaryKey(),
  installId: text("install_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const appStateTable = pgTable("app_state", {
  id: uuid("id").defaultRandom().primaryKey(),
  installId: text("install_id").notNull().unique(),
  settings: jsonb("settings").notNull(),
  focus: jsonb("focus").notNull(),
  accountability: jsonb("accountability").notNull(),
  stats: jsonb("stats").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const blockEventsTable = pgTable("block_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  installId: text("install_id").notNull(),
  eventType: text("event_type").notNull(),
  item: text("item").notNull(),
  reason: text("reason").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const accountabilityInvitesTable = pgTable("accountability_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerInstallId: text("owner_install_id").notNull(),
  code: text("code").notNull().unique(),
  partnerName: text("partner_name"),
  partnerContact: text("partner_contact"),
  linkedAt: timestamp("linked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  usageCount: integer("usage_count").default(0).notNull(),
});

export const insertInstallSchema = createInsertSchema(installsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertAppStateSchema = createInsertSchema(appStateTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertBlockEventSchema = createInsertSchema(blockEventsTable).omit({
  id: true,
  occurredAt: true,
});
export const insertAccountabilityInviteSchema = createInsertSchema(
  accountabilityInvitesTable,
).omit({
  id: true,
  createdAt: true,
});

export type InsertInstall = z.infer<typeof insertInstallSchema>;
export type Install = typeof installsTable.$inferSelect;
export type InsertAppState = z.infer<typeof insertAppStateSchema>;
export type AppState = typeof appStateTable.$inferSelect;
export type InsertBlockEvent = z.infer<typeof insertBlockEventSchema>;
export type BlockEvent = typeof blockEventsTable.$inferSelect;
export type InsertAccountabilityInvite = z.infer<
  typeof insertAccountabilityInviteSchema
>;
export type AccountabilityInvite =
  typeof accountabilityInvitesTable.$inferSelect;
