import { customType, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: string | Uint8Array }>(
  {
    dataType: () => "bytea",
    toDriver: (value) => Buffer.from(value),
    fromDriver: (value) =>
      typeof value === "string"
        ? Buffer.from(value.replace(/^\\x/, ""), "hex")
        : value,
  },
);

/** The id is the hash of the bytes, so a stored image never changes. */
export const media = pgTable("media", {
  id: text().primaryKey(),
  data: bytea().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
