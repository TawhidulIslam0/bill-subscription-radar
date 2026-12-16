import assert from "node:assert/strict";
import test from "node:test";
import { addCycle, dateInTimeZone, dateOnly, daysBetween } from "../src/utils/dates.js";

const date = (value: Date | string) => dateOnly(value).toISOString().slice(0, 10);

test("monthly and quarterly cycles clamp at the target month's final day", () => {
  assert.equal(date(addCycle(dateOnly("2025-01-31"), "monthly")), "2025-02-28");
  assert.equal(date(addCycle(dateOnly("2024-01-31"), "monthly")), "2024-02-29");
  assert.equal(date(addCycle(dateOnly("2025-01-31"), "quarterly")), "2025-04-30");
});

test("annual cycles clamp leap day and weekly cycles add exactly seven UTC days", () => {
  assert.equal(date(addCycle(dateOnly("2024-02-29"), "annual")), "2025-02-28");
  assert.equal(date(addCycle(dateOnly("2026-12-29"), "weekly")), "2027-01-05");
});

test("dateOnly rejects impossible calendar dates", () => {
  assert.throws(() => dateOnly("2025-02-29"), /Invalid date/);
  assert.throws(() => dateOnly("2025-13-01"), /Invalid date/);
});

test("daysBetween uses calendar days independent of daylight-saving transitions", () => {
  assert.equal(daysBetween(dateOnly("2026-03-07"), dateOnly("2026-03-09")), 2);
});

test("dateInTimeZone derives the correct local calendar day across UTC midnight", () => {
  assert.equal(dateInTimeZone(new Date("2026-12-15T02:00:00.000Z"), "America/Los_Angeles").toISOString().slice(0, 10), "2026-12-14");
  assert.equal(dateInTimeZone(new Date("2026-12-14T23:00:00.000Z"), "Asia/Tokyo").toISOString().slice(0, 10), "2026-12-15");
});
