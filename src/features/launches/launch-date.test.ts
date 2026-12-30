import { describe, expect, test } from "bun:test";
import { productHuntDay, productHuntLaunchAt } from "./launch-date";

describe("Product Hunt day", () => {
  test("is 3:01 in Lima in winter and 2:01 in summer", () => {
    expect(productHuntLaunchAt("2027-02-06").toISOString()).toBe(
      "2027-02-06T08:01:00.000Z",
    );
    expect(productHuntLaunchAt("2027-07-06").toISOString()).toBe(
      "2027-07-06T07:01:00.000Z",
    );
  });

  test.each(["2027-03-14", "2027-03-15", "2027-11-07", "2027-11-08"])(
    "round-trips around the clock change on %s",
    (day) => {
      expect(productHuntDay(productHuntLaunchAt(day))).toBe(day);
    },
  );
});
