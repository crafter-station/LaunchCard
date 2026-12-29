import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { isCoreTeamMember } from "./core-team";
import { createAuth } from "./create-auth";

const { db, close } = await createTestDatabase();
const credentials = { clientId: "id", clientSecret: "secret" };
const auth = createAuth({
  db,
  baseURL: "http://localhost:4330",
  secret: "test-secret-with-at-least-32-characters",
  google: credentials,
  github: credentials,
});

beforeAll(async () => {
  await db
    .insert(schema.coreTeamMembers)
    .values([
      { email: "member@example.com" },
      { email: "leaving@example.com" },
    ]);
});

afterAll(close);

test("membership ignores case and surrounding spaces", async () => {
  expect(await isCoreTeamMember(db, " Member@Example.com ")).toBe(true);
});

describe("GitHub OAuth flow", () => {
  const origin = "http://localhost:4330";

  async function signInWithGitHub(email: string, verified = true) {
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("/login/oauth/access_token")) {
        return Response.json({
          access_token: "token",
          token_type: "bearer",
          scope: "read:user,user:email",
        });
      }
      if (url.endsWith("/user/emails")) {
        return Response.json([
          { email, primary: true, verified, visibility: null },
        ]);
      }
      if (url.endsWith("/user")) {
        return Response.json({ id: email, login: "test", name: "Test", email });
      }
      throw new Error(`Unexpected request to ${url}`);
    }) as typeof fetch);

    const { headers, response } = await auth.api.signInSocial({
      body: { provider: "github", callbackURL: "/dashboard" },
      returnHeaders: true,
    });
    const state = new URL(response.url ?? "").searchParams.get("state");
    const cookie = headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const result = await auth.handler(
      new Request(
        `${origin}/api/auth/callback/github?code=code&state=${state}`,
        { headers: { cookie } },
      ),
    );
    fetchSpy.mockRestore();
    return result;
  }

  const hasSession = (response: Response) =>
    response.headers
      .getSetCookie()
      .some((value) => /session_token=[^;]+/.test(value));

  afterEach(async () => {
    await db.delete(schema.user);
  });

  test("signs in a member", async () => {
    const response = await signInWithGitHub("member@example.com");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toEndWith("/dashboard");
    expect(hasSession(response)).toBe(true);
  });

  test("sends a stranger back to the login page without a session", async () => {
    const response = await signInWithGitHub("stranger@example.com");
    expect(response.headers.get("location")).toBe(
      "/login?error=not_in_core_team",
    );
    expect(hasSession(response)).toBe(false);
    expect(await db.select().from(schema.user)).toHaveLength(0);
  });

  test("rejects a member whose email is not verified", async () => {
    const response = await signInWithGitHub("member@example.com", false);
    expect(hasSession(response)).toBe(false);
    expect(await db.select().from(schema.user)).toHaveLength(0);
  });

  test("sends a removed member back to the login page", async () => {
    await db
      .insert(schema.coreTeamMembers)
      .values({ email: "former@example.com" });
    await signInWithGitHub("former@example.com");
    await db
      .delete(schema.coreTeamMembers)
      .where(eq(schema.coreTeamMembers.email, "former@example.com"));
    const response = await signInWithGitHub("former@example.com");
    expect(response.headers.get("location")).toBe(
      "/login?error=not_in_core_team",
    );
    expect(hasSession(response)).toBe(false);
  });
});
