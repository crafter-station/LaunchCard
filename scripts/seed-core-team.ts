import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { z } from "zod";
import { normalizeEmail } from "../src/lib/auth/core-team";
import { coreTeamMembers } from "../src/lib/db/schema";

const { DATABASE_URL, CORE_TEAM_BOOTSTRAP_EMAILS } = z
  .object({
    DATABASE_URL: z.string().min(1),
    CORE_TEAM_BOOTSTRAP_EMAILS: z.string().min(1),
  })
  .parse(process.env);

const emails = z
  .array(z.email())
  .min(1)
  .parse(CORE_TEAM_BOOTSTRAP_EMAILS.split(",").map(normalizeEmail));

const db = drizzle({ client: neon(DATABASE_URL), casing: "snake_case" });

// Runs on every production deploy, so it must never restore a removed member.
if ((await db.$count(coreTeamMembers)) > 0) {
  console.log("Core team already exists. Nothing to add.");
} else {
  const added = await db
    .insert(coreTeamMembers)
    .values(emails.map((email) => ({ email })))
    .onConflictDoNothing()
    .returning({ email: coreTeamMembers.email });
  console.log(`Core team members added: ${added.length}`);
}
