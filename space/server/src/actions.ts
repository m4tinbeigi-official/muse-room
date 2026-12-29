// اتاق کار میوز — a tiny live room showing what Muse is doing right now.
//
// The data model is deliberately generic (owner, main Muse, subagents,
// connected people, projects) so anyone can fork this space from GitHub and
// seed it with their own state. Nothing personal is hard-coded here: the
// first-run seed arrives through the `seedRoom` action arguments.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const museStatus = z.enum(["working", "waiting", "idle", "done"]);
const personStatus = z.enum(["connected", "busy", "offline"]);
const projectStatus = z.enum(["active", "paused", "done"]);
const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .default("#0082FB");

const agentInput = z.object({
  name: z.string().trim().min(1).max(60),
  project: z.string().trim().max(80).default(""),
  task: z.string().trim().max(200).default(""),
  status: museStatus.default("working"),
  color,
});

const personLook = z.enum([
  "none",
  "hat",
  "glasses",
  "headphones",
  "bow",
  "cap",
  "scarf",
  "star",
]);

const personInput = z.object({
  name: z.string().trim().min(1).max(60),
  museName: z.string().trim().max(60).default(""),
  note: z.string().trim().max(200).default(""),
  status: personStatus.default("connected"),
  look: personLook.default("none"),
  color,
});

const projectInput = z.object({
  name: z.string().trim().min(1).max(80),
  status: projectStatus.default("active"),
  note: z.string().trim().max(200).default(""),
  progress: z.number().int().min(0).max(100).default(0),
});

const roomResponse = z.object({
  settings: z
    .object({
      ownerName: z.string(),
      museName: z.string(),
      museStatus,
      museTask: z.string(),
      updatedAt: z.string(),
    })
    .nullable(),
  agents: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      project: z.string(),
      task: z.string(),
      status: museStatus,
      color: z.string(),
      updatedAt: z.string(),
    }),
  ),
  people: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      museName: z.string(),
      note: z.string(),
      status: personStatus,
      look: personLook,
      color: z.string(),
    }),
  ),
  projects: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      status: projectStatus,
      note: z.string(),
      progress: z.number(),
    }),
  ),
  activity: z.array(
    z.object({
      id: z.number(),
      kind: z.enum(["muse", "agent", "person", "project", "system"]),
      text: z.string(),
      createdAt: z.string(),
    }),
  ),
});

const okResponse = z.object({ ok: z.literal(true) });

async function loadRoom(ctx: Ctx): Promise<z.infer<typeof roomResponse>> {
  const db = ctx.db<typeof schema>();
  const [settingsRows, agentRows, peopleRows, projectRows, activityRows] = await Promise.all([
    db.select().from(schema.settings).limit(1),
    db.select().from(schema.agents).orderBy(asc(schema.agents.sort), asc(schema.agents.id)),
    db.select().from(schema.people).orderBy(asc(schema.people.sort), asc(schema.people.id)),
    db.select().from(schema.projects).orderBy(asc(schema.projects.sort), asc(schema.projects.id)),
    db.select().from(schema.activity).orderBy(desc(schema.activity.id)).limit(30),
  ]);
  const s = settingsRows[0];
  return {
    settings: s
      ? {
          ownerName: s.ownerName,
          museName: s.museName,
          museStatus: s.museStatus,
          museTask: s.museTask,
          updatedAt: s.updatedAt.toISOString(),
        }
      : null,
    agents: agentRows.map((a) => ({
      id: a.id,
      name: a.name,
      project: a.project,
      task: a.task,
      status: a.status,
      color: a.color,
      updatedAt: a.updatedAt.toISOString(),
    })),
    people: peopleRows.map((p) => ({
      id: p.id,
      name: p.name,
      museName: p.museName,
      note: p.note,
      status: p.status,
      look: p.look,
      color: p.color,
    })),
    projects: projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      note: p.note,
      progress: p.progress,
    })),
    activity: activityRows.map((a) => ({
      id: a.id,
      kind: a.kind,
      text: a.text,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

type ActivityKind = "muse" | "agent" | "person" | "project" | "system";

/** Appends one line to the room timeline; keeps only the newest 200 rows. */
async function logActivity(ctx: Ctx, kind: ActivityKind, text: string) {
  const trimmed = text.trim().slice(0, 200);
  if (!trimmed) return;
  const db = ctx.db<typeof schema>();
  const last = await db
    .select()
    .from(schema.activity)
    .orderBy(desc(schema.activity.id))
    .limit(1);
  if (last[0]?.text === trimmed) return;
  await db.insert(schema.activity).values({ kind, text: trimmed, createdAt: new Date() });
  const rows = await db
    .select({ id: schema.activity.id })
    .from(schema.activity)
    .orderBy(desc(schema.activity.id));
  const stale = rows.slice(200);
  for (const row of stale) {
    await db.delete(schema.activity).where(eq(schema.activity.id, row.id));
  }
}

async function ensureSettings(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.settings).limit(1);
  if (rows.length === 0) {
    await db.insert(schema.settings).values({ id: 1, updatedAt: new Date() });
  }
}

export const Actions = {
  getRoom: defineAction({
    description: "Returns the whole room: main Muse status, subagents, connected people and projects.",
    request: z.object({}),
    response: roomResponse,
    async handler(ctx) {
      return loadRoom(ctx);
    },
  }),

  seedRoom: defineAction({
    description:
      "Seeds the room with an initial state (owner, main Muse, subagents, people, projects). Runs only when the room is still empty, so it never overwrites edits.",
    request: z.object({
      ownerName: z.string().trim().max(60).default(""),
      museName: z.string().trim().min(1).max(60).default("میوز"),
      museStatus: museStatus.default("idle"),
      museTask: z.string().trim().max(200).default(""),
      agents: z.array(agentInput).max(12).default([]),
      people: z.array(personInput).max(24).default([]),
      projects: z.array(projectInput).max(24).default([]),
    }),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.settings).limit(1);
      if (existing.length > 0) return { seeded: false };
      const now = new Date();
      await db.insert(schema.settings).values({
        id: 1,
        ownerName: args.ownerName,
        museName: args.museName,
        museStatus: args.museStatus,
        museTask: args.museTask,
        updatedAt: now,
      });
      if (args.agents.length > 0) {
        await db.insert(schema.agents).values(
          args.agents.map((a, i) => ({ ...a, sort: i, updatedAt: now })),
        );
      }
      if (args.people.length > 0) {
        await db
          .insert(schema.people)
          .values(args.people.map((p, i) => ({ ...p, sort: i })));
      }
      if (args.projects.length > 0) {
        await db
          .insert(schema.projects)
          .values(args.projects.map((p, i) => ({ ...p, sort: i })));
      }
      await logActivity(ctx, "system", "اتاق کار ساخته شد");
      ctx.invalidateQueries();
      return { seeded: true };
    },
  }),

  updateMuse: defineAction({
    description: "Updates the main Muse: owner name, Muse name, current status and what it is doing now.",
    request: z.object({
      ownerName: z.string().trim().max(60),
      museName: z.string().trim().min(1).max(60),
      museStatus,
      museTask: z.string().trim().max(200),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSettings(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.settings)
        .set({ ...args, updatedAt: new Date() })
        .where(eq(schema.settings.id, 1));
      if (args.museTask) await logActivity(ctx, "muse", `${args.museName}: ${args.museTask}`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveAgent: defineAction({
    description: "Creates or updates one subagent desk: its name, project, current task, status and accent color.",
    request: agentInput.extend({ id: z.number().int().positive().nullable().default(null) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id !== null) {
        await db
          .update(schema.agents)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(schema.agents.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const existing = await db.select({ id: schema.agents.id }).from(schema.agents);
      const [inserted] = await db
        .insert(schema.agents)
        .values({ ...values, sort: existing.length, updatedAt: new Date() })
        .returning({ id: schema.agents.id });
      if (!inserted) throw new Error("saveAgent: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteAgent: defineAction({
    description: "Removes one subagent desk from the room.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.agents).where(eq(schema.agents.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  savePerson: defineAction({
    description: "Creates or updates one connected person: name, their Muse's name, a short note and status.",
    request: personInput.extend({ id: z.number().int().positive().nullable().default(null) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id !== null) {
        await db.update(schema.people).set(values).where(eq(schema.people.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const existing = await db.select({ id: schema.people.id }).from(schema.people);
      const [inserted] = await db
        .insert(schema.people)
        .values({ ...values, sort: existing.length })
        .returning({ id: schema.people.id });
      if (!inserted) throw new Error("savePerson: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deletePerson: defineAction({
    description: "Removes one connected person from the room.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.people).where(eq(schema.people.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveProject: defineAction({
    description: "Creates or updates one project shown in the room.",
    request: projectInput.extend({ id: z.number().int().positive().nullable().default(null) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id !== null) {
        await db.update(schema.projects).set(values).where(eq(schema.projects.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const existing = await db.select({ id: schema.projects.id }).from(schema.projects);
      const [inserted] = await db
        .insert(schema.projects)
        .values({ ...values, sort: existing.length })
        .returning({ id: schema.projects.id });
      if (!inserted) throw new Error("saveProject: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteProject: defineAction({
    description: "Removes one project from the room.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.projects).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  applySnapshot: defineAction({
    description:
      "Replaces the live activity snapshot: main Muse status/task plus the full current list of subagents. When people and/or projects are included they replace those lists too; when omitted they are left untouched. Used by the hourly refresh and by Muse itself whenever its activity changes.",
    request: z.object({
      museStatus,
      museTask: z.string().trim().max(200),
      agents: z.array(agentInput).max(12),
      people: z.array(personInput).max(24).optional(),
      projects: z.array(projectInput).max(24).optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSettings(ctx);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const before = await db.select().from(schema.settings).limit(1);
      await db
        .update(schema.settings)
        .set({ museStatus: args.museStatus, museTask: args.museTask, updatedAt: now })
        .where(eq(schema.settings.id, 1));
      await db.delete(schema.agents);
      if (args.agents.length > 0) {
        await db.insert(schema.agents).values(
          args.agents.map((a, i) => ({ ...a, sort: i, updatedAt: now })),
        );
      }
      if (args.people) {
        await db.delete(schema.people);
        if (args.people.length > 0) {
          await db
            .insert(schema.people)
            .values(args.people.map((p, i) => ({ ...p, sort: i })));
        }
      }
      if (args.projects) {
        await db.delete(schema.projects);
        if (args.projects.length > 0) {
          await db
            .insert(schema.projects)
            .values(args.projects.map((p, i) => ({ ...p, sort: i })));
        }
      }
      const museName = before[0]?.museName ?? "میوز";
      if (args.museTask) await logActivity(ctx, "muse", `${museName}: ${args.museTask}`);
      for (const a of args.agents) {
        if (a.task) await logActivity(ctx, "agent", `${a.name}: ${a.task}`);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  importRoom: defineAction({
    description:
      "Replaces the whole room with an imported configuration (owner, main Muse, subagents, people, projects). Used by the setup import so anyone can move their room between spaces.",
    request: z.object({
      ownerName: z.string().trim().max(60).default(""),
      museName: z.string().trim().min(1).max(60).default("میوز"),
      museStatus: museStatus.default("idle"),
      museTask: z.string().trim().max(200).default(""),
      agents: z.array(agentInput).max(12).default([]),
      people: z.array(personInput).max(24).default([]),
      projects: z.array(projectInput).max(24).default([]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSettings(ctx);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .update(schema.settings)
        .set({
          ownerName: args.ownerName,
          museName: args.museName,
          museStatus: args.museStatus,
          museTask: args.museTask,
          updatedAt: now,
        })
        .where(eq(schema.settings.id, 1));
      await db.delete(schema.agents);
      await db.delete(schema.people);
      await db.delete(schema.projects);
      if (args.agents.length > 0) {
        await db.insert(schema.agents).values(
          args.agents.map((a, i) => ({ ...a, sort: i, updatedAt: now })),
        );
      }
      if (args.people.length > 0) {
        await db
          .insert(schema.people)
          .values(args.people.map((p, i) => ({ ...p, sort: i })));
      }
      if (args.projects.length > 0) {
        await db
          .insert(schema.projects)
          .values(args.projects.map((p, i) => ({ ...p, sort: i })));
      }
      await logActivity(ctx, "system", "پیکربندی اتاق وارد شد");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestRefresh: defineAction({
    description:
      "Asks the owner's Muse to look at what it and its subagents are doing right now and save a fresh snapshot into the room.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx) {
      const result = await ctx.agent.spawnTask(
        [
          `Update the "Muse work room" space (slug: ${ctx.slug}) with what is happening right now. This runs every hour and also on demand, so the room is always fresh.`,
          `First read the current room through the space's getRoom action so you keep the existing people and projects.`,
          `Look at your current activity: what you (the main Muse) are doing at this moment, and every subagent currently running — which project each one is on and what exactly it is doing.`,
          `Also refresh the connected people (who the owner is in contact with, their Muse's name, a short note, status connected/busy/offline, and a distinct character look per person — look: hat/glasses/headphones/bow/cap/scarf/star plus a distinct color as #RRGGBB — so each person is recognisable at a glance in the room; keep a person's existing look and color stable across refreshes) and the projects (name, status active/paused/done, a short note, progress 0-100 only when you genuinely know it, otherwise keep the previous value).`,
          `Then return the result through the space's applySnapshot action: museStatus (working/waiting/idle/done), museTask (one short Persian sentence), agents (name, project, task in short Persian, status, color as #RRGGBB), people, and projects.`,
          `If no subagent is running, pass an empty agents list. Do not invent activity, people, projects or progress; report only what is real right now, and keep previous people/projects when nothing changed.`,
        ].join("\n"),
        {
          expectsAction: "applySnapshot",
          dedupeKey: `room-refresh-${Math.floor(Date.now() / 60000)}`,
        },
      );
      if (!result.ok) return { ok: false, error: result.error };
      return { ok: true, error: null };
    },
  }),
} satisfies ActionsModule;
