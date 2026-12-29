import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { coreTeamMembers } from "@/lib/db/schema";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function isCoreTeamMember(db: Database, email: string) {
  const members = await db
    .select({ email: coreTeamMembers.email })
    .from(coreTeamMembers)
    .where(eq(coreTeamMembers.email, normalizeEmail(email)))
    .limit(1);
  return members.length > 0;
}
