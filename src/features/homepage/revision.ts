export function isRevisionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

export function isNullableRevisionId(value: unknown): value is string | null {
  return value === null || isRevisionId(value);
}

export function isRevisionVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value < 2_147_483_647;
}

export function previewPath(revision: { id: string; version: number }) {
  return `/staff/homepage/preview/${revision.id}?version=${revision.version}`;
}

export function previewContentPath(revision: { id: string; version: number }) {
  return `/staff/homepage/preview/${revision.id}/content?version=${revision.version}`;
}

export function parsePreviewVersion(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const version = Number(value);
  return isRevisionVersion(version) ? version : null;
}

export function submissionTransition(status: unknown) {
  if (status === "DRAFT") return "submit";
  if (status === "IN_REVIEW") return "alreadySubmitted";
  return "blocked";
}

export function validateSubmission(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["revisionId", "version", "confirmed"].includes(key)) ||
      !isRevisionId(input.revisionId) || !isRevisionVersion(input.version) || input.confirmed !== true) return null;
  return { revisionId: input.revisionId, version: input.version };
}

export type ReviewDecisionAction = "approve" | "requestChanges";

export function reviewTransition(status: unknown, decision: ReviewDecisionAction) {
  if (status === "IN_REVIEW") return decision;
  if (status === "APPROVED" && decision === "approve") return "alreadyApproved";
  if (status === "CHANGES_REQUESTED" && decision === "requestChanges") return "alreadyReturned";
  return "blocked";
}

export const reviewReasonLimit = 1000;

export function validateReviewReason(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter a reason describing the changes needed." };
  }
  const reason = value.trim();
  if (Array.from(reason).length > reviewReasonLimit) {
    return { valid: false as const, message: "Keep the feedback within 1,000 characters." };
  }
  if (Array.from(reason).some(character => {
    const code = character.charCodeAt(0);
    return code !== 10 && code !== 13 && (code < 32 || code === 127);
  })) {
    return { valid: false as const, message: "Feedback contains invalid control characters." };
  }
  return { valid: true as const, reason };
}

export function validateReviewDecision(value: unknown):
  | { valid: true; input: { revisionId: string; version: number; expectedLiveRevisionId: string | null; decision: ReviewDecisionAction; reason: string | null } }
  | { valid: false; message: string; field?: "reason" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Confirm the review decision before continuing." };
  }
  const input = value as Record<string, unknown>;
  const allowedKeys = ["revisionId", "version", "expectedLiveRevisionId", "decision", "reason", "confirmed"];
  if (Object.keys(input).some(key => !allowedKeys.includes(key)) ||
      !isRevisionId(input.revisionId) || !isRevisionVersion(input.version) ||
      !isNullableRevisionId(input.expectedLiveRevisionId) || input.confirmed !== true ||
      (input.decision !== "approve" && input.decision !== "requestChanges")) {
    return { valid: false, message: "The review request is invalid. Reload the queue and try again." };
  }
  if (input.decision === "requestChanges") {
    const reason = validateReviewReason(input.reason);
    if (!reason.valid) return { valid: false, message: reason.message, field: "reason" };
    return {
      valid: true,
      input: {
        revisionId: input.revisionId,
        version: input.version,
        expectedLiveRevisionId: input.expectedLiveRevisionId,
        decision: "requestChanges",
        reason: reason.reason,
      },
    };
  }
  if (input.reason !== undefined && input.reason !== null && input.reason !== "") {
    return { valid: false, message: "Approval does not accept a change-request reason." };
  }
  return {
    valid: true,
    input: {
      revisionId: input.revisionId,
      version: input.version,
      expectedLiveRevisionId: input.expectedLiveRevisionId,
      decision: "approve",
      reason: null,
    },
  };
}

export function publishTransition(status: unknown) {
  if (status === "APPROVED") return "publish";
  if (status === "PUBLISHED") return "alreadyPublished";
  return "blocked";
}

export function validatePublishDecision(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const allowedKeys = ["revisionId", "version", "expectedLiveRevisionId", "operationId", "confirmed"];
  if (Object.keys(input).some(key => !allowedKeys.includes(key)) ||
      !isRevisionId(input.revisionId) || !isRevisionVersion(input.version) ||
      !isNullableRevisionId(input.expectedLiveRevisionId) || !isRevisionId(input.operationId) ||
      input.confirmed !== true) return null;
  return {
    revisionId: input.revisionId,
    version: input.version,
    expectedLiveRevisionId: input.expectedLiveRevisionId,
    operationId: input.operationId,
  };
}

export function validateRestoreDecision(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["sourceRevisionId", "confirmed"].includes(key)) ||
      !isRevisionId(input.sourceRevisionId) || input.confirmed !== true) return null;
  return { sourceRevisionId: input.sourceRevisionId };
}

export const MAX_REVERT_VERSIONS_BACK = 3;

export type RevertTargetRef = {
  targetId: string;
  targetNumber: number;
};

/**
 * Returns a map from each revertible revision row (the currently deployed live version
 * and the 2 published versions immediately before it, up to `maxBack` rows total) to
 * its immediate previous published version.
 */
export function selectRevertTargetMap(
  revisions: readonly { id: string; number: number; status: string }[],
  liveRevisionId: string | null,
  maxBack = MAX_REVERT_VERSIONS_BACK,
): Map<string, RevertTargetRef> {
  const result = new Map<string, RevertTargetRef>();
  if (!liveRevisionId) return result;

  const publishedChain = revisions
    .filter(rev => rev.status === "PUBLISHED")
    .slice()
    .sort((a, b) => b.number - a.number);

  const liveIndex = publishedChain.findIndex(rev => rev.id === liveRevisionId);
  if (liveIndex === -1) return result;

  const fromLive = publishedChain.slice(liveIndex);
  const limit = Math.min(maxBack, fromLive.length - 1);
  for (let index = 0; index < limit; index += 1) {
    const current = fromLive[index];
    const previous = fromLive[index + 1];
    if (current && previous) {
      result.set(current.id, { targetId: previous.id, targetNumber: previous.number });
    }
  }
  return result;
}

export function selectRevertibleRevisionIds(
  revisions: readonly { id: string; number: number; status: string }[],
  liveRevisionId: string | null,
  maxBack = MAX_REVERT_VERSIONS_BACK,
): Set<string> {
  const map = selectRevertTargetMap(revisions, liveRevisionId, maxBack);
  return new Set(Array.from(map.values()).map(entry => entry.targetId));
}

export function validateRevertDecision(value: unknown):
  | { valid: true; input: { sourceRevisionId: string; reason: string } }
  | { valid: false; message: string; field?: "reason" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Confirm reverting the selected revision and explain what should change." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["sourceRevisionId", "reason", "confirmed"].includes(key)) ||
      !isRevisionId(input.sourceRevisionId) || input.confirmed !== true) {
    return { valid: false, message: "The revert request is invalid. Reload history and try again." };
  }
  const checked = validateReviewReason(input.reason);
  if (!checked.valid) {
    return { valid: false, field: "reason", message: checked.message };
  }
  return {
    valid: true,
    input: {
      sourceRevisionId: input.sourceRevisionId,
      reason: checked.reason,
    },
  };
}

export function validateStartDraftDecision(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["confirmed", "replacePending"].includes(key)) ||
      input.confirmed !== true ||
      (input.replacePending !== undefined && typeof input.replacePending !== "boolean")) return null;
  return { replacePending: Boolean(input.replacePending) };
}

export function revisionStatusLabel(status: string, isLive = false) {
  if (isLive && status === "PUBLISHED") return "Live";
  switch (status) {
    case "DRAFT": return "Draft";
    case "IN_REVIEW": return "In review";
    case "CHANGES_REQUESTED": return "Changes requested";
    case "APPROVED": return "Approved";
    case "PUBLISHED": return "Previously published";
    case "REPLACED": return "Replaced";
    default: return status;
  }
}

export function eventKindLabel(kind: string) {
  switch (kind) {
    case "CREATED": return "Draft created";
    case "SUBMITTED": return "Submitted for review";
    case "CHANGES_REQUESTED": return "Changes requested";
    case "APPROVED": return "Approved";
    case "PUBLISHED": return "Published";
    case "RESTORED": return "Restored as draft";
    case "REPLACED": return "Replaced";
    case "WITHDRAWN": return "Withdrawn";
    default: return kind;
  }
}
