export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_PIXELS = 16_000_000;
export const PHOTO_ALT_MAX_LENGTH = 240;

export const ALLOWED_PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ALLOWED_SHARP_FORMATS = ["jpeg", "png", "webp"] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export function isAllowedPhotoMimeType(value: unknown): value is AllowedPhotoMimeType {
  return typeof value === "string" && (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(value.toLowerCase());
}

export function isAllowedSharpFormat(value: unknown): boolean {
  return typeof value === "string" && (ALLOWED_SHARP_FORMATS as readonly string[]).includes(value.toLowerCase());
}

export function validatePhotoByteSize(byteSize: unknown) {
  if (typeof byteSize !== "number" || !Number.isFinite(byteSize) || byteSize <= 0) {
    return { valid: false as const, message: "Select a non-empty JPEG, PNG or WebP photo." };
  }
  if (byteSize > PHOTO_MAX_BYTES) {
    return { valid: false as const, message: "Choose a photo of 5 MB or smaller." };
  }
  return { valid: true as const };
}

export function validatePhotoDimensions(width: unknown, height: unknown) {
  if (typeof width !== "number" || typeof height !== "number" ||
      !Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return { valid: false as const, message: "The selected image dimensions could not be read." };
  }
  if (width * height > PHOTO_MAX_PIXELS) {
    return { valid: false as const, message: "Choose a photo of 16 megapixels or smaller." };
  }
  return { valid: true as const, width, height, pixels: width * height };
}

export function validatePhotoAltText(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Add alternative text describing the campus photo." };
  }
  const alt = value.trim();
  if (Array.from(alt).length > PHOTO_ALT_MAX_LENGTH) {
    return { valid: false as const, message: "Keep alternative text within 240 characters." };
  }
  if (Array.from(alt).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    return { valid: false as const, message: "Use a single line of text for alternative text." };
  }
  return { valid: true as const, alt };
}

export function validatePhotoRules(input: {
  mimeType: unknown;
  byteSize: unknown;
  width: unknown;
  height: unknown;
  altText: unknown;
}) {
  if (!isAllowedPhotoMimeType(input.mimeType)) {
    return { valid: false as const, field: "file" as const, message: "Select a JPEG, PNG or WebP photo." };
  }
  const size = validatePhotoByteSize(input.byteSize);
  if (!size.valid) return { valid: false as const, field: "file" as const, message: size.message };
  const dimensions = validatePhotoDimensions(input.width, input.height);
  if (!dimensions.valid) return { valid: false as const, field: "file" as const, message: dimensions.message };
  const alt = validatePhotoAltText(input.altText);
  if (!alt.valid) return { valid: false as const, field: "altText" as const, message: alt.message };
  return { valid: true as const, alt: alt.alt, width: dimensions.width, height: dimensions.height };
}

export function staffMediaPath(assetId: string) {
  return `/api/staff/media/${assetId}`;
}

export function publicMediaPath(assetId: string) {
  return `/api/media/public/${assetId}`;
}
