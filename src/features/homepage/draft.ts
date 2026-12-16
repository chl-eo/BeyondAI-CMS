import {
  validateHomepageContent,
  type HomepageContent,
  type HomepageContentKey,
  type HomepageSectionId,
} from "./content";
import { validateHeadline } from "./headline";
import { isNullableRevisionId, isRevisionId, isRevisionVersion } from "./revision";

export type HeadlineDraft = {
  id: string;
  number: number;
  version: number;
  headline: string;
  content: HomepageContent;
  welcomePhotoAssetId?: string | null;
  photoAssetId?: string | null;
  updatedAt: string;
  restoredFromNumber?: number | null;
  revertNote?: { actorName: string; reason: string; createdAt: string } | null;
};

export type DraftSaveResult =
  | { kind: "saved"; draft: HeadlineDraft }
  | { kind: "conflict"; draft: HeadlineDraft | null }
  | { kind: "invalid"; message: string; field?: HomepageContentKey; section?: HomepageSectionId };

export type ParsedDraftInput = {
  revisionId: string;
  version: number;
  headline: string;
  content?: HomepageContent;
  welcomePhotoAssetId?: string | null;
  photoAssetId?: string | null;
};

export function validateDraftInput(value: unknown):
  | { valid: true; input: ParsedDraftInput }
  | { valid: false; message: string; field?: HomepageContentKey; section?: HomepageSectionId } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false as const, message: "The save request is invalid. Reload the editor and try again." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["revisionId", "version", "headline", "content", "welcomePhotoAssetId", "photoAssetId"].includes(key)) ||
      !isRevisionId(input.revisionId) || !isRevisionVersion(input.version)) {
    return { valid: false as const, message: "The save request is invalid. Reload the editor and try again." };
  }
  if (input.welcomePhotoAssetId !== undefined && !isNullableRevisionId(input.welcomePhotoAssetId)) {
    return { valid: false as const, message: "The selected welcome photo reference is invalid." };
  }
  if (input.photoAssetId !== undefined && !isNullableRevisionId(input.photoAssetId)) {
    return { valid: false as const, message: "The selected campus photo reference is invalid." };
  }
  const photoFields = {
    ...(input.welcomePhotoAssetId !== undefined ? { welcomePhotoAssetId: input.welcomePhotoAssetId } : {}),
    ...(input.photoAssetId !== undefined ? { photoAssetId: input.photoAssetId } : {}),
  };
  if (input.content !== undefined) {
    const checked = validateHomepageContent(input.content);
    if (!checked.valid) return checked;
    if (input.headline !== undefined) {
      const headline = validateHeadline(input.headline);
      if (!headline.valid) return { valid: false, message: headline.message, field: "headline", section: "welcome" };
      if (headline.headline !== checked.content.headline) {
        return { valid: false, message: "The save request is invalid. Reload the editor and try again." };
      }
    }
    return {
      valid: true as const,
      input: {
        revisionId: input.revisionId,
        version: Number(input.version),
        headline: checked.content.headline,
        content: checked.content,
        ...photoFields,
      },
    };
  }
  const headline = validateHeadline(input.headline);
  if (!headline.valid) return { ...headline, field: "headline" as const, section: "welcome" as const };
  return {
    valid: true as const,
    input: {
      revisionId: input.revisionId,
      version: Number(input.version),
      headline: headline.headline,
      ...photoFields,
    },
  };
}
