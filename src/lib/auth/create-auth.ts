import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import type { Database } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { isCoreTeamMember } from "./core-team";

interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

interface AuthOptions {
  db: Database;
  baseURL: string;
  secret: string;
  google: ProviderCredentials;
  github: ProviderCredentials | null;
}

export function createAuth({
  db,
  baseURL,
  secret,
  google,
  github,
}: AuthOptions) {
  async function assertCoreTeam(email: string, emailVerified: boolean) {
    if (!emailVerified || !(await isCoreTeamMember(db, email))) {
      throw new APIError(
        "FOUND",
        { message: "not_in_core_team" },
        { location: "/login?error=not_in_core_team" },
      );
    }
  }

  return betterAuth({
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders: { google, ...(github && { github }) },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: true },
    },
    onAPIError: { errorURL: "/login" },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            await assertCoreTeam(user.email, user.emailVerified);
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const owner = await db.query.user.findFirst({
              columns: { email: true, emailVerified: true },
              where: (user, { eq }) => eq(user.id, session.userId),
            });
            await assertCoreTeam(
              owner?.email ?? "",
              owner?.emailVerified ?? false,
            );
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
