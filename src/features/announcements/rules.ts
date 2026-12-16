import {
  isNullableRevisionId,
  isRevisionId,
  isRevisionVersion,
  validateReviewReason,
  type ReviewDecisionAction,
} from "../homepage/revision";

import {
  ANNOUNCEMENT_FULL_CONTENT_HTML_LIMIT,
  ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT,
  announcementPlainText,
  sanitizeAnnouncementHtml,
} from "./rich-text";

export const ANNOUNCEMENT_TITLE_LIMIT = 120;
export const ANNOUNCEMENT_SUMMARY_LIMIT = 240;
export const PUBLIC_ANNOUNCEMENT_LIMIT = 5;
export const MAX_ACTIVE_ANNOUNCEMENTS = 5;

function hasDisallowedControlChars(text: string, allowNewlines: boolean) {
  return Array.from(text).some(character => {
    const code = character.charCodeAt(0);
    if (allowNewlines && (code === 10 || code === 13)) return false;
    return code < 32 || code === 127;
  });
}

export function validateAnnouncementTitle(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter an announcement title." };
  }
  const title = value.trim();
  if (Array.from(title).length > ANNOUNCEMENT_TITLE_LIMIT) {
    return { valid: false as const, message: `Use ${ANNOUNCEMENT_TITLE_LIMIT} characters or fewer for the title.` };
  }
  if (hasDisallowedControlChars(title, false)) {
    return { valid: false as const, message: "Use a single line of text for the title." };
  }
  return { valid: true as const, title };
}

export function validateAnnouncementSummary(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter an announcement summary." };
  }
  const summary = value.trim();
  if (Array.from(summary).length > ANNOUNCEMENT_SUMMARY_LIMIT) {
    return { valid: false as const, message: `Use ${ANNOUNCEMENT_SUMMARY_LIMIT} characters or fewer for the summary.` };
  }
  if (hasDisallowedControlChars(summary, true)) {
    return { valid: false as const, message: "Summary contains invalid control characters." };
  }
  return { valid: true as const, summary };
}

export function validateAnnouncementFullContent(value: unknown) {
  if (value === undefined || value === null || value === "") {
    return { valid: true as const, fullContent: "" };
  }
  if (typeof value !== "string") {
    return { valid: false as const, message: "Full information must be formatted text." };
  }
  const sanitized = sanitizeAnnouncementHtml(value);
  if (Array.from(sanitized).length > ANNOUNCEMENT_FULL_CONTENT_HTML_LIMIT) {
    return { valid: false as const, message: "Full information is too long. Shorten the content or remove extra formatting." };
  }
  if (Array.from(announcementPlainText(sanitized)).length > ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT) {
    return {
      valid: false as const,
      message: `Use ${ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT.toLocaleString()} text characters or fewer for full information.`,
    };
  }
  return { valid: true as const, fullContent: sanitized };
}

export function validateAnnouncementContent(
  titleValue: unknown,
  summaryValue: unknown,
  fullContentValue?: unknown,
):
  | { valid: true; title: string; summary: string; fullContent: string }
  | { valid: false; field: "title" | "summary" | "fullContent"; message: string } {
  const title = validateAnnouncementTitle(titleValue);
  if (!title.valid) return { valid: false, field: "title", message: title.message };
  const summary = validateAnnouncementSummary(summaryValue);
  if (!summary.valid) return { valid: false, field: "summary", message: summary.message };
  const fullContent = validateAnnouncementFullContent(fullContentValue);
  if (!fullContent.valid) return { valid: false, field: "fullContent", message: fullContent.message };
  return { valid: true, title: title.title, summary: summary.summary, fullContent: fullContent.fullContent };
}

export function validateCreateAnnouncementInput(value: unknown):
  | { valid: true; input: { title: string; summary: string; fullContent: string } }
  | { valid: false; message: string; field?: "title" | "summary" | "fullContent" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "The announcement request is invalid." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["title", "summary", "fullContent"].includes(key))) {
    return { valid: false, message: "The announcement request contains unrecognized fields." };
  }
  const checked = validateAnnouncementContent(input.title, input.summary, input.fullContent);
  if (!checked.valid) return checked;
  return { valid: true, input: { title: checked.title, summary: checked.summary, fullContent: checked.fullContent } };
}

export function validateSaveAnnouncementDraft(value: unknown):
  | { valid: true; input: { announcementId: string; revisionId: string; version: number; title: string; summary: string; fullContent: string } }
  | { valid: false; message: string; field?: "title" | "summary" | "fullContent" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "The save request is invalid." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["announcementId", "revisionId", "version", "title", "summary", "fullContent"].includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.revisionId) || !isRevisionVersion(input.version)) {
    return { valid: false, message: "The save request is invalid. Reload announcements and try again." };
  }
  const checked = validateAnnouncementContent(input.title, input.summary, input.fullContent);
  if (!checked.valid) return checked;
  return {
    valid: true,
    input: {
      announcementId: input.announcementId,
      revisionId: input.revisionId,
      version: input.version,
      title: checked.title,
      summary: checked.summary,
      fullContent: checked.fullContent,
    },
  };
}

export function validateAnnouncementStartDraft(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["announcementId", "confirmed", "replacePending"].includes(key)) ||
      !isRevisionId(input.announcementId) || input.confirmed !== true ||
      (input.replacePending !== undefined && typeof input.replacePending !== "boolean")) return null;
  return { announcementId: input.announcementId, replacePending: Boolean(input.replacePending) };
}

export function validateAnnouncementSubmit(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["announcementId", "revisionId", "version", "confirmed"].includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.revisionId) ||
      !isRevisionVersion(input.version) || input.confirmed !== true) return null;
  return { announcementId: input.announcementId, revisionId: input.revisionId, version: input.version };
}

export function validateAnnouncementReview(value: unknown):
  | { valid: true; input: { announcementId: string; revisionId: string; version: number; expectedLiveRevisionId: string | null; decision: ReviewDecisionAction; reason: string | null } }
  | { valid: false; message: string; field?: "reason" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Confirm the review decision before continuing." };
  }
  const input = value as Record<string, unknown>;
  const allowedKeys = ["announcementId", "revisionId", "version", "expectedLiveRevisionId", "decision", "reason", "confirmed"];
  if (Object.keys(input).some(key => !allowedKeys.includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.revisionId) ||
      !isRevisionVersion(input.version) || !isNullableRevisionId(input.expectedLiveRevisionId) ||
      input.confirmed !== true || (input.decision !== "approve" && input.decision !== "requestChanges")) {
    return { valid: false, message: "The review request is invalid." };
  }
  if (input.decision === "requestChanges") {
    const reason = validateReviewReason(input.reason);
    if (!reason.valid) return { valid: false, message: reason.message, field: "reason" };
    return {
      valid: true,
      input: {
        announcementId: input.announcementId,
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
      announcementId: input.announcementId,
      revisionId: input.revisionId,
      version: input.version,
      expectedLiveRevisionId: input.expectedLiveRevisionId,
      decision: "approve",
      reason: null,
    },
  };
}

export function validateAnnouncementPublish(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const allowedKeys = ["announcementId", "revisionId", "version", "expectedLiveRevisionId", "operationId", "confirmed"];
  if (Object.keys(input).some(key => !allowedKeys.includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.revisionId) ||
      !isRevisionVersion(input.version) || !isNullableRevisionId(input.expectedLiveRevisionId) ||
      !isRevisionId(input.operationId) || input.confirmed !== true) return null;
  return {
    announcementId: input.announcementId,
    revisionId: input.revisionId,
    version: input.version,
    expectedLiveRevisionId: input.expectedLiveRevisionId,
    operationId: input.operationId,
  };
}

export function validateAnnouncementWithdraw(value: unknown):
  | { valid: true; input: { announcementId: string; expectedLiveRevisionId: string; reason: string } }
  | { valid: false; message: string; field?: "reason" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Confirm withdrawal with a required reason." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["announcementId", "expectedLiveRevisionId", "reason", "confirmed"].includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.expectedLiveRevisionId) ||
      input.confirmed !== true) {
    return { valid: false, message: "The withdrawal request is invalid." };
  }
  const reason = validateReviewReason(input.reason);
  if (!reason.valid) return { valid: false, message: reason.message, field: "reason" };
  return {
    valid: true,
    input: {
      announcementId: input.announcementId,
      expectedLiveRevisionId: input.expectedLiveRevisionId,
      reason: reason.reason,
    },
  };
}

export function validateAnnouncementRevert(value: unknown):
  | { valid: true; input: { announcementId: string; sourceRevisionId: string; reason: string } }
  | { valid: false; message: string; field?: "reason" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Confirm reverting the notice and explain what should change." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["announcementId", "sourceRevisionId", "reason", "confirmed"].includes(key)) ||
      !isRevisionId(input.announcementId) || !isRevisionId(input.sourceRevisionId) || input.confirmed !== true) {
    return { valid: false, message: "The revert request is invalid. Reload history and try again." };
  }
  const reason = validateReviewReason(input.reason);
  if (!reason.valid) return { valid: false, field: "reason", message: reason.message };
  return {
    valid: true,
    input: {
      announcementId: input.announcementId,
      sourceRevisionId: input.sourceRevisionId,
      reason: reason.reason,
    },
  };
}

export type PublicAnnouncementCandidate = {
  id: string;
  title: string;
  summary: string;
  status: string;
  publishedAt: string | Date | null;
  withdrawnAt: string | Date | null;
};

export function selectPublicAnnouncements<T extends PublicAnnouncementCandidate>(items: readonly T[]): T[] {
  return items
    .filter(item => item.status === "PUBLISHED" && item.withdrawnAt === null && item.publishedAt !== null)
    .slice()
    .sort((a, b) => {
      const timeA = new Date(a.publishedAt!).getTime();
      const timeB = new Date(b.publishedAt!).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return b.id > a.id ? 1 : b.id < a.id ? -1 : 0;
    })
    .slice(0, PUBLIC_ANNOUNCEMENT_LIMIT);
}

export function announcementStatusLabel(status: string, isLive = false) {
  if (isLive && status === "PUBLISHED") return "Published";
  switch (status) {
    case "DRAFT": return "Draft";
    case "IN_REVIEW": return "In review";
    case "CHANGES_REQUESTED": return "Changes requested";
    case "APPROVED": return "Approved";
    case "PUBLISHED": return "Previously published";
    case "REPLACED": return "Replaced";
    case "WITHDRAWN": return "Withdrawn";
    default: return status;
  }
}
