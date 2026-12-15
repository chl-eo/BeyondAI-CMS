import { expect, test } from "vitest";
import { validateHeadline } from "@/features/homepage/headline";
import { validateDraftInput } from "@/features/homepage/draft";

test.each([undefined, null, 123, "", " \t\n "])("rejects a missing or blank headline (%j)", value => {
  expect(validateHeadline(value).valid).toBe(false);
});

test.each(["A", "a".repeat(100), "École  José", "🧠".repeat(100)])("accepts headline boundaries and Unicode", headline => {
  expect(validateHeadline("  " + headline + "  ")).toEqual({ valid: true, headline });
});

test("rejects 101 characters and control characters", () => {
  expect(validateHeadline("a".repeat(101)).valid).toBe(false);
  expect(validateHeadline("🧠".repeat(101)).valid).toBe(false);
  expect(validateHeadline("A\u0000B").valid).toBe(false);
  expect(validateHeadline("Two\nlines").valid).toBe(false);
});

const command = { revisionId: "00000000-0000-4000-8000-000000000001", version: 1, headline: "  A headline  " };

test("a save accepts only the headline and the expected saved version", () => {
  expect(validateDraftInput(command)).toEqual({ valid: true, input: { ...command, headline: "A headline" } });
  for (const value of [null, [], {}, { ...command, version: 0 }, { ...command, version: "1" },
    { ...command, version: 1.5 }, { ...command, version: 2_147_483_647 }, { ...command, revisionId: "invalid" },
    { ...command, status: "PUBLISHED" }, { ...command, siteId: "other" }]) {
    expect(validateDraftInput(value).valid).toBe(false);
  }
});

test("markup is accepted as plain text", () => {
  const headline = "<script>alert('text')</script>";
  expect(validateHeadline(headline)).toEqual({ valid: true, headline });
});
