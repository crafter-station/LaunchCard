import { type CardStyle, LOCALES, ROTATION_MODES } from "@launch-card/core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const localeEnum = pgEnum("locale", LOCALES);
export const rotationModeEnum = pgEnum("rotation_mode", ROTATION_MODES);
export const launchStatusEnum = pgEnum("launch_status", [
  "draft",
  "published",
  "paused",
]);
export const placementKindEnum = pgEnum("placement_kind", [
  "web",
  "readme",
  "desktop",
]);
export const placementModeEnum = pgEnum("placement_mode", ["auto", "selected"]);

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const launches = pgTable(
  "launches",
  {
    id: uuid().primaryKey().defaultRandom(),
    externalId: text().unique(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    logoUrl: text(),
    coverUrl: text(),
    /** Chosen in this panel. It wins over the cover from Signals, and a sync never changes it. */
    customCoverUrl: text(),
    accentColor: text(),
    websiteUrl: text(),
    teaserUrl: text(),
    productHuntUrl: text(),
    launchAt: timestamp({ withTimezone: true }).notNull(),
    eventAt: timestamp({ withTimezone: true }),
    eventUrl: text(),
    teaserDays: integer(),
    recapHours: integer(),
    priority: integer().notNull().default(0),
    status: launchStatusEnum().notNull().default("draft"),
    createdBy: text(),
    ...timestamps,
  },
  (table) => [
    index().on(table.status, table.launchAt),
    check(
      "launches_teaser_days_range",
      sql`${table.teaserDays} between 0 and 60`,
    ),
    check(
      "launches_recap_hours_range",
      sql`${table.recapHours} between 0 and 720`,
    ),
  ],
);

export const launchTranslations = pgTable(
  "launch_translations",
  {
    launchId: uuid()
      .notNull()
      .references(() => launches.id, { onDelete: "cascade" }),
    locale: localeEnum().notNull(),
    tagline: text().notNull(),
    description: text(),
  },
  (table) => [primaryKey({ columns: [table.launchId, table.locale] })],
);

export const placements = pgTable("placements", {
  id: uuid().primaryKey().defaultRandom(),
  publicKey: text().notNull().unique(),
  name: text().notNull(),
  url: text(),
  kind: placementKindEnum().notNull().default("web"),
  mode: placementModeEnum().notNull().default("auto"),
  locale: localeEnum(),
  style: jsonb().$type<CardStyle>().notNull(),
  showBrand: boolean().notNull().default(true),
  isActive: boolean().notNull().default(true),
  ...timestamps,
});

export const placementLaunches = pgTable(
  "placement_launches",
  {
    placementId: uuid()
      .notNull()
      .references(() => placements.id, { onDelete: "cascade" }),
    launchId: uuid()
      .notNull()
      .references(() => launches.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.placementId, table.launchId] }),
    index().on(table.launchId),
  ],
);

export const launchPlacementExclusions = pgTable(
  "launch_placement_exclusions",
  {
    placementId: uuid()
      .notNull()
      .references(() => placements.id, { onDelete: "cascade" }),
    launchId: uuid()
      .notNull()
      .references(() => launches.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.placementId, table.launchId] }),
    index().on(table.launchId),
  ],
);

export const metricsDaily = pgTable(
  "metrics_daily",
  {
    day: date({ mode: "string" }).notNull(),
    placementId: uuid()
      .notNull()
      .references(() => placements.id, { onDelete: "cascade" }),
    launchId: uuid()
      .notNull()
      .references(() => launches.id, { onDelete: "cascade" }),
    impressions: integer().notNull().default(0),
    clicks: integer().notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.placementId, table.launchId, table.day] }),
    index().on(table.launchId, table.day),
    index().on(table.day),
  ],
);

export const settings = pgTable(
  "settings",
  {
    id: integer().primaryKey().default(1),
    isPaused: boolean().notNull().default(false),
    teaserDays: integer().notNull().default(3),
    liveHours: integer().notNull().default(24),
    recapHours: integer().notNull().default(24),
    rotationMode: rotationModeEnum().notNull().default("carousel"),
    rotationSeconds: integer().notNull().default(8),
    brandName: text().notNull().default("Crafter Station"),
    brandUrl: text().notNull().default("https://crafter.run"),
    brandLogoLightUrl: text(),
    brandLogoDarkUrl: text(),
    launchesSyncedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("settings_single_row", sql`${table.id} = 1`),
    check(
      "settings_teaser_days_range",
      sql`${table.teaserDays} between 0 and 60`,
    ),
    check(
      "settings_live_hours_range",
      sql`${table.liveHours} between 1 and 72`,
    ),
    check(
      "settings_recap_hours_range",
      sql`${table.recapHours} between 0 and 720`,
    ),
    check(
      "settings_rotation_seconds_range",
      sql`${table.rotationSeconds} between 3 and 60`,
    ),
  ],
);
