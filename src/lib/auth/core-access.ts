import { z } from "zod";

const PROFILE_URL = "https://api.crafter.run/v1/signals/me";
const TIMEOUT_MS = 4_000;

export type Member = App.Locals["member"];
export type Access =
  | { state: "allowed"; member: Member }
  | { state: "signed_out" | "not_in_core_team" | "unavailable" };

// The answer also carries a phone number: keep only these fields and never log it.
const profile = z.object({
  viewer: z.object({
    handle: z.string().min(1),
    displayName: z.string().min(1),
    email: z.string().nullish(),
    role: z.string(),
    active: z.boolean(),
  }),
});

/** Signals decides who is Core. Anything but a clear yes keeps the panel closed. */
export async function checkCoreAccess(
  token: string,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<Access> {
  try {
    const response = await request(PROFILE_URL, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return { state: "not_in_core_team" };
    if (!response.ok) {
      console.error(`Core access check answered ${response.status}`);
      return { state: "unavailable" };
    }
    const parsed = profile.safeParse(await response.json());
    if (!parsed.success) {
      console.error("Core access check answered an unknown format");
      return { state: "unavailable" };
    }
    const { viewer } = parsed.data;
    if (viewer.role !== "core" || !viewer.active) {
      return { state: "not_in_core_team" };
    }
    return {
      state: "allowed",
      member: {
        email: viewer.email ?? `@${viewer.handle}`,
        name: viewer.displayName,
        image: null,
      },
    };
  } catch {
    console.error("Core access check failed");
    return { state: "unavailable" };
  }
}
