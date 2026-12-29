import { afterAll, beforeEach, expect, test } from "bun:test";
import * as schema from "@/lib/db/schema";
import { createTestDatabase } from "@/lib/db/testing";
import { addMember, listMembers, memberInput, removeMember } from "./members";

const { db, close } = await createTestDatabase();
const actor = "actor@example.com";

beforeEach(async () => {
  await db.delete(schema.coreTeamMembers);
  await db.delete(schema.user);
  await db.insert(schema.coreTeamMembers).values({ email: actor });
});
afterAll(close);

test("normalizes and validates emails", () => {
  expect(memberInput.parse({ email: " New@Example.com " }).email).toBe(
    "new@example.com",
  );
  expect(memberInput.safeParse({ email: "nope" }).success).toBe(false);
});

test("adding the same member twice keeps one row", async () => {
  await addMember(db, "new@example.com", actor);
  await addMember(db, "new@example.com", actor);
  expect(await listMembers(db)).toHaveLength(2);
});

test("members cannot remove themselves", async () => {
  expect(await removeMember(db, actor, "Actor@Example.com")).toBe(false);
  expect(await listMembers(db)).toHaveLength(1);
});

test("removing a member closes only their sessions", async () => {
  await addMember(db, "leaving@example.com", actor);
  await db.insert(schema.user).values([
    { id: "1", name: "A", email: actor },
    { id: "2", name: "B", email: "leaving@example.com" },
  ]);
  const expiresAt = new Date(Date.now() + 60_000);
  await db.insert(schema.session).values([
    { id: "1", token: "1", userId: "1", expiresAt },
    { id: "2", token: "2", userId: "2", expiresAt },
  ]);
  expect(await removeMember(db, "leaving@example.com", actor)).toBe(true);
  const sessions = await db.select().from(schema.session);
  expect(sessions.map(({ userId }) => userId)).toEqual(["1"]);
});
