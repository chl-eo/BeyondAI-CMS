import { expect, test } from "vitest";
import {
  eventKindLabel,
  parsePreviewVersion,
  publishTransition,
  reviewTransition,
  revisionStatusLabel,
  selectRevertibleRevisionIds,
  selectRevertTargetMap,
  submissionTransition,
  validatePublishDecision,
  validateRestoreDecision,
  validateRevertDecision,
  validateReviewDecision,
  validateReviewReason,
  validateStartDraftDecision,
  validateSubmission,
} from "@/features/homepage/revision";

const revId = "00000000-0000-4000-8000-000000000001";
const liveId = "00000000-0000-4000-8000-000000000002";
const opId = "00000000-0000-4000-8000-000000000003";
const command = { revisionId: revId, version: 2, confirmed: true };

test("submission requires an explicit confirmation and only a saved revision reference", () => {
  expect(validateSubmission(command)).toEqual({ revisionId: revId, version: 2 });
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
  for (const status of ["PUBLISHED", "APPROVED", "CHANGES_REQUESTED", "REPLACED", null, undefined]) {
    expect(submissionTransition(status)).toBe("blocked");
  }
});

test("review transitions allow approve or requestChanges only from IN_REVIEW with idempotent repeats", () => {
  expect(reviewTransition("IN_REVIEW", "approve")).toBe("approve");
  expect(reviewTransition("IN_REVIEW", "requestChanges")).toBe("requestChanges");
  expect(reviewTransition("APPROVED", "approve")).toBe("alreadyApproved");
  expect(reviewTransition("CHANGES_REQUESTED", "requestChanges")).toBe("alreadyReturned");
  expect(reviewTransition("APPROVED", "requestChanges")).toBe("blocked");
  expect(reviewTransition("CHANGES_REQUESTED", "approve")).toBe("blocked");
  for (const status of ["DRAFT", "PUBLISHED", "REPLACED", null]) {
    expect(reviewTransition(status, "approve")).toBe("blocked");
    expect(reviewTransition(status, "requestChanges")).toBe("blocked");
  }
});

test("requestChanges requires a non-empty bounded reason and approval forbids extra fields", () => {
  expect(validateReviewReason("  Clarify the admissions timeline.  ")).toEqual({ valid: true, reason: "Clarify the admissions timeline." });
  expect(validateReviewReason("   ").valid).toBe(false);
  expect(validateReviewReason("a".repeat(1001)).valid).toBe(false);
  expect(validateReviewReason("Line 1\nLine 2").valid).toBe(true);
  expect(validateReviewReason("Bad\u0007bell").valid).toBe(false);

  expect(validateReviewDecision({
    revisionId: revId, version: 2, expectedLiveRevisionId: liveId, decision: "approve", confirmed: true,
  })).toEqual({
    valid: true,
    input: { revisionId: revId, version: 2, expectedLiveRevisionId: liveId, decision: "approve", reason: null },
  });

  expect(validateReviewDecision({
    revisionId: revId, version: 2, expectedLiveRevisionId: null, decision: "requestChanges", reason: "  Add more detail. ", confirmed: true,
  })).toEqual({
    valid: true,
    input: { revisionId: revId, version: 2, expectedLiveRevisionId: null, decision: "requestChanges", reason: "Add more detail." },
  });

  expect(validateReviewDecision({
    revisionId: revId, version: 2, expectedLiveRevisionId: liveId, decision: "requestChanges", reason: "   ", confirmed: true,
  })).toMatchObject({ valid: false, field: "reason" });

  expect(validateReviewDecision({
    revisionId: revId, version: 2, expectedLiveRevisionId: liveId, decision: "approve", reason: "Not allowed", confirmed: true,
  }).valid).toBe(false);
});

test("publish transitions require APPROVED and explicit operationId validation", () => {
  expect(publishTransition("APPROVED")).toBe("publish");
  expect(publishTransition("PUBLISHED")).toBe("alreadyPublished");
  for (const status of ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "REPLACED", null]) {
    expect(publishTransition(status)).toBe("blocked");
  }

  expect(validatePublishDecision({
    revisionId: revId, version: 3, expectedLiveRevisionId: liveId, operationId: opId, confirmed: true,
  })).toEqual({
    revisionId: revId, version: 3, expectedLiveRevisionId: liveId, operationId: opId,
  });

  expect(validatePublishDecision({
    revisionId: revId, version: 3, expectedLiveRevisionId: liveId, operationId: "not-a-uuid", confirmed: true,
  })).toBeNull();
  expect(validatePublishDecision({
    revisionId: revId, version: 3, expectedLiveRevisionId: liveId, operationId: opId, confirmed: false,
  })).toBeNull();
});

test("restore and start-draft validators require explicit confirmation and known fields", () => {
  expect(validateRestoreDecision({ sourceRevisionId: revId, confirmed: true })).toEqual({ sourceRevisionId: revId });
  expect(validateRestoreDecision({ sourceRevisionId: revId, confirmed: false })).toBeNull();
  expect(validateRestoreDecision({ sourceRevisionId: "bad", confirmed: true })).toBeNull();
  expect(validateRestoreDecision({ sourceRevisionId: revId, confirmed: true, extra: 1 })).toBeNull();

  expect(validateRevertDecision({ sourceRevisionId: revId, reason: "  Revert to previous copy and fix typo. ", confirmed: true })).toEqual({
    valid: true,
    input: { sourceRevisionId: revId, reason: "Revert to previous copy and fix typo." },
  });
  expect(validateRevertDecision({ sourceRevisionId: revId, reason: "   ", confirmed: true }))
    .toMatchObject({ valid: false, field: "reason" });
  expect(validateRevertDecision({ sourceRevisionId: revId, reason: "Valid reason", confirmed: false }).valid).toBe(false);

  expect(validateStartDraftDecision({ confirmed: true })).toEqual({ replacePending: false });
  expect(validateStartDraftDecision({ confirmed: true, replacePending: true })).toEqual({ replacePending: true });
  expect(validateStartDraftDecision({ confirmed: false })).toBeNull();
});

test("status and event labels are human readable", () => {
  expect(revisionStatusLabel("PUBLISHED", true)).toBe("Live");
  expect(revisionStatusLabel("PUBLISHED", false)).toBe("Previously published");
  expect(revisionStatusLabel("CHANGES_REQUESTED")).toBe("Changes requested");
  expect(eventKindLabel("APPROVED")).toBe("Approved");
  expect(eventKindLabel("PUBLISHED")).toBe("Published");
  expect(eventKindLabel("RESTORED")).toBe("Restored as draft");
});

test("selectRevertTargetMap lets the current live version and last 2 published versions revert to their previous version", () => {
  const revisions = [
    { id: "r18", number: 18, status: "DRAFT" },
    { id: "r17", number: 17, status: "PUBLISHED" },
    { id: "r16", number: 16, status: "PUBLISHED" },
    { id: "r15", number: 15, status: "PUBLISHED" },
    { id: "r14", number: 14, status: "PUBLISHED" },
    { id: "r13", number: 13, status: "PUBLISHED" },
  ];

  const map = selectRevertTargetMap(revisions, "r17");
  expect(map.get("r17")).toEqual({ targetId: "r16", targetNumber: 16 });
  expect(map.get("r16")).toEqual({ targetId: "r15", targetNumber: 15 });
  expect(map.get("r15")).toEqual({ targetId: "r14", targetNumber: 14 });
  expect(map.has("r14")).toBe(false);
  expect(map.has("r13")).toBe(false);
  expect(map.has("r18")).toBe(false);

  const allowed = selectRevertibleRevisionIds(revisions, "r17");
  expect(Array.from(allowed)).toEqual(["r16", "r15", "r14"]);
});
