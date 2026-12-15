import { expect, test } from "vitest";
import { parsePreviewVersion, submissionTransition, validateSubmission } from "@/features/homepage/revision";

const command = { revisionId: "00000000-0000-4000-8000-000000000001", version: 2, confirmed: true };

test("submission requires an explicit confirmation and only a saved revision reference", () => {
  expect(validateSubmission(command)).toEqual({ revisionId: command.revisionId, version: 2 });
  for (const value of [null, [], {}, { ...command, confirmed: false }, { ...command, confirmed: undefined },
    { ...command, version: 0 }, { ...command, version: "2" }, { ...command, revisionId: "other" },
    { ...command, actorId: "another-person" }, { ...command, headline: "Unseen text" }, { ...command, siteId: "other" }]) {
    expect(validateSubmission(value)).toBeNull();
  }
});

test.each([undefined, ["1", "2"], "", "0", "-1", "1.5", "1e2", " 1", "01", "2147483647"])("invalid preview version %j is rejected", value => {
  expect(parsePreviewVersion(value)).toBeNull();
});

test("preview versions identify one saved version", () => {
  expect(parsePreviewVersion("1")).toBe(1);
  expect(parsePreviewVersion("123")).toBe(123);
});

test("only a draft enters review and repeating an in-review transition is idempotent", () => {
  expect(submissionTransition("DRAFT")).toBe("submit");
  expect(submissionTransition("IN_REVIEW")).toBe("alreadySubmitted");
  for (const status of ["PUBLISHED", "APPROVED", "withdrawn", null, undefined]) {
    expect(submissionTransition(status)).toBe("blocked");
  }
});
