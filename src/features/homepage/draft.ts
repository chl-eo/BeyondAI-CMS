import { validateHeadline } from "./headline";
import { isRevisionId, isRevisionVersion } from "./revision";

export type HeadlineDraft = {
  id: string;
  number: number;
  version: number;
  headline: string;
  updatedAt: string;
};

export type DraftSaveResult =
  | { kind: "saved"; draft: HeadlineDraft }
  | { kind: "conflict"; draft: HeadlineDraft | null }
  | { kind: "invalid"; message: string; field?: "headline" };

export function validateDraftInput(value: unknown):
  | { valid: true; input: { revisionId: string; version: number; headline: string } }
  | { valid: false; message: string; field?: "headline" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false as const, message: "The save request is invalid. Reload the editor and try again." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["revisionId", "version", "headline"].includes(key)) ||
      !isRevisionId(input.revisionId) || !isRevisionVersion(input.version)) {
    return { valid: false as const, message: "The save request is invalid. Reload the editor and try again." };
  }
  const headline = validateHeadline(input.headline);
  if (!headline.valid) return { ...headline, field: "headline" as const };
  return {
    valid: true as const,
    input: { revisionId: input.revisionId, version: Number(input.version), headline: headline.headline },
  };
}
