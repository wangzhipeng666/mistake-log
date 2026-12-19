import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const questions = sqliteTable("questions", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  created: integer("created").notNull(),
  revision: integer("revision").notNull(),
  data: text("data").notNull(),
}, t => [index("owner_created").on(t.owner, t.created)]);

export const preferences = sqliteTable("preferences", {
  owner: text("owner").primaryKey(),
  hideSamples: integer("hide_samples").notNull(),
});
