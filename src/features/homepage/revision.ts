export function isRevisionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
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
