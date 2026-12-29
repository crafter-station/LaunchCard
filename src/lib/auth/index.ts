import {
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
} from "astro:env/server";
import { db } from "@/lib/db/client";
import { isCoreTeamMember } from "./core-team";
import { createAuth } from "./create-auth";

const github =
  GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET
    ? { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET }
    : null;

export const isGitHubEnabled = github !== null;

export const auth = createAuth({
  db,
  baseURL: BETTER_AUTH_URL,
  secret: BETTER_AUTH_SECRET,
  google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET },
  github,
});

export async function getMember(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session || !(await isCoreTeamMember(db, session.user.email))) {
    return null;
  }
  const { email, name, image } = session.user;
  return { email, name, image: image ?? null };
}
