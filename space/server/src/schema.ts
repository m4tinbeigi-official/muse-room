import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  ownerName: text("owner_name").notNull().default(""),
  museName: text("muse_name").notNull().default("میوز"),
  museStatus: text("muse_status", {
    enum: ["working", "waiting", "idle", "done"],
  })
    .notNull()
    .default("idle"),
  museTask: text("muse_task").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const agents = sqliteTable("agents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  project: text("project").notNull().default(""),
  task: text("task").notNull().default(""),
  status: text("status", { enum: ["working", "waiting", "idle", "done"] })
    .notNull()
    .default("working"),
  color: text("color").notNull().default("#0082FB"),
  sort: integer("sort").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const people = sqliteTable("people", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  museName: text("muse_name").notNull().default(""),
  note: text("note").notNull().default(""),
  look: text("look", {
    enum: ["none", "hat", "glasses", "headphones", "bow", "cap", "scarf", "star"],
  })
    .notNull()
    .default("none"),
  color: text("color").notNull().default("#0082FB"),
  status: text("status", { enum: ["connected", "busy", "offline"] })
    .notNull()
    .default("connected"),
  sort: integer("sort").notNull().default(0),
});

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "paused", "done"] })
    .notNull()
    .default("active"),
  note: text("note").notNull().default(""),
  progress: integer("progress").notNull().default(0),
  sort: integer("sort").notNull().default(0),
});

export const activity = sqliteTable("activity", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["muse", "agent", "person", "project", "system"] })
    .notNull()
    .default("system"),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
