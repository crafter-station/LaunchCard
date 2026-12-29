import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { normalizeEmail } from "@/lib/auth/core-team";
import type { Database } from "@/lib/db/client";
import { coreTeamMembers, session, user } from "@/lib/db/schema";

export const memberInput = z.object({
  email: z
    .string()
    .max(254)
    .transform(normalizeEmail)
    .pipe(z.email("Escribe un correo válido")),
});

export function listMembers(db: Database) {
  return db
    .select({
      email: coreTeamMembers.email,
      createdAt: coreTeamMembers.createdAt,
      name: user.name,
      image: user.image,
    })
    .from(coreTeamMembers)
    .leftJoin(user, eq(user.email, coreTeamMembers.email))
    .orderBy(asc(coreTeamMembers.createdAt), asc(coreTeamMembers.email));
}

export async function addMember(db: Database, email: string, actor: string) {
  await db
    .insert(coreTeamMembers)
    .values({ email, addedBy: actor })
    .onConflictDoNothing();
}

export async function removeMember(db: Database, email: string, actor: string) {
  const removed = await db
    .delete(coreTeamMembers)
    .where(
      and(
        eq(coreTeamMembers.email, email),
        ne(coreTeamMembers.email, normalizeEmail(actor)),
      ),
    )
    .returning({ email: coreTeamMembers.email });
  if (removed.length === 0) return false;

  await db
    .delete(session)
    .where(
      inArray(
        session.userId,
        db.select({ id: user.id }).from(user).where(eq(user.email, email)),
      ),
    );
  return true;
}
