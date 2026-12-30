import { afterAll, beforeAll, expect, type Mock, spyOn, test } from "bun:test";
import { checkCoreAccess } from "./core-access";

const viewer = {
  handle: "ada",
  displayName: "Ada",
  email: "ada@example.com",
  phoneE164: "+51999999999",
  role: "core",
  active: true,
};
const check = (body: unknown, status = 200) =>
  checkCoreAccess("token", async () => Response.json(body, { status }));

let logged: Mock<typeof console.error>;
beforeAll(() => {
  logged = spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => logged.mockRestore());

test("an active Core member gets in, without the phone number", async () => {
  expect(await check({ viewer })).toEqual({
    state: "allowed",
    member: { email: "ada@example.com", name: "Ada", image: null },
  });
  const { state } = await check({ viewer: { ...viewer, email: null } });
  expect(state).toBe("allowed");
});

test("the session token travels as a bearer", async () => {
  let sent: RequestInit | undefined;
  await checkCoreAccess("abc", async (_, init) => {
    sent = init;
    return Response.json({ viewer });
  });
  expect(sent?.headers).toEqual({ Authorization: "Bearer abc" });
  expect(sent?.redirect).toBe("error");
});

test("anyone else stays out", async () => {
  const outside = { state: "not_in_core_team" } as const;
  expect(await check({ viewer: { ...viewer, role: "crew" } })).toEqual(outside);
  expect(await check({ viewer: { ...viewer, active: false } })).toEqual(
    outside,
  );
  expect(await check({ error: "not_found" }, 404)).toEqual(outside);
});

test("a doubtful answer keeps the panel closed and logs no data", async () => {
  const closed = { state: "unavailable" } as const;
  logged.mockClear();
  expect(await check({}, 401)).toEqual(closed);
  expect(await check({}, 503)).toEqual(closed);
  expect(await check({ viewer: { ...viewer, active: "yes" } })).toEqual(closed);
  expect(
    await checkCoreAccess("token", async () => {
      throw new Error("down");
    }),
  ).toEqual(closed);
  expect(JSON.stringify(logged.mock.calls)).not.toContain(viewer.phoneE164);
});
