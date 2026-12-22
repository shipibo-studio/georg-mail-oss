// Display preferences of one person who opens the dashboard: theme, accent, language, time format,
// sender avatars and interface sounds. Kept in D1 so they follow the person to every device; the browser keeps a
// copy in localStorage for the first paint. Only closed sets of values are accepted.
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Database } from "../db/client";
import { memberPreferences } from "../db/schema";
import type { MailEnv } from "../http/mail-env";
import { validate } from "../http/validation";

export const PREFERENCE_OPTIONS = {
  theme: ["system", "light", "dark"],
  accent: ["purple", "fuchsia", "green", "blue", "orange"],
  locale: ["en", "es-419", "pt-BR"],
  clock: ["24h", "12h"],
  avatars: ["faces", "initials"],
  sounds: ["on", "off"],
} as const;

export const preferencesSchema = z
  .strictObject({
    theme: z.enum(PREFERENCE_OPTIONS.theme).optional(),
    accent: z.enum(PREFERENCE_OPTIONS.accent).optional(),
    locale: z.enum(PREFERENCE_OPTIONS.locale).optional(),
    clock: z.enum(PREFERENCE_OPTIONS.clock).optional(),
    avatars: z.enum(PREFERENCE_OPTIONS.avatars).optional(),
    sounds: z.enum(PREFERENCE_OPTIONS.sounds).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Send at least one preference.");

export type Preferences = z.infer<typeof preferencesSchema>;

/** The person's saved preferences, or null before they change any. */
export async function readPreferences(db: Database, email: string): Promise<Preferences | null> {
  const [row] = await db
    .select({ preferences: memberPreferences.preferences })
    .from(memberPreferences)
    .where(eq(memberPreferences.email, email))
    .limit(1);
  return (row?.preferences as Preferences | undefined) ?? null;
}

/** Merges the changed preferences into what is saved and returns the result. */
export async function savePreferences(db: Database, email: string, changes: Preferences): Promise<Preferences> {
  const merged = { ...(await readPreferences(db, email)), ...changes };
  const now = Date.now();
  await db
    .insert(memberPreferences)
    .values({ email, preferences: merged, updatedAt: now })
    .onConflictDoUpdate({ target: memberPreferences.email, set: { preferences: merged, updatedAt: now } });
  return merged;
}

/**
 * /dashboard/api/preferences: the signed-in person's own, behind the dashboard session. Not under
 * the mailbox, so a person without one (a customer of the hosted product) reaches them too.
 */
export const preferencesRoutes = new Hono<MailEnv>()
  .get("/", async (context) => {
    const { email } = context.get("dashboard");
    return context.json({ preferences: await readPreferences(context.get("db"), email) });
  })
  .put("/", validate("json", preferencesSchema), async (context) => {
    const { email } = context.get("dashboard");
    return context.json(await savePreferences(context.get("db"), email, context.req.valid("json")));
  });
