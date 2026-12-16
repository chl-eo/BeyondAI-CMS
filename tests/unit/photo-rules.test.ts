import { expect, test } from "vitest";
import {
  PHOTO_MAX_BYTES,
  PHOTO_MAX_PIXELS,
  validatePhotoAltText,
  validatePhotoByteSize,
  validatePhotoDimensions,
  validatePhotoRules,
} from "@/features/media/photo";

test("accepts JPEG, PNG and WebP at the 5 MB and 16 megapixel boundaries with valid alt text", () => {
  for (const mimeType of ["image/jpeg", "image/png", "image/webp"]) {
    expect(validatePhotoRules({
      mimeType,
      byteSize: PHOTO_MAX_BYTES,
      width: 4000,
      height: 4000,
      altText: "  Students discussing data in a seminar  ",
    })).toEqual({
      valid: true,
      alt: "Students discussing data in a seminar",
      width: 4000,
      height: 4000,
    });
  }
  expect(4000 * 4000).toBe(PHOTO_MAX_PIXELS);
});

test("rejects unsupported MIME types, oversized bytes, oversized pixels and blank alt text", () => {
  for (const mimeType of ["image/svg+xml", "image/gif", "application/pdf", "", null]) {
    expect(validatePhotoRules({ mimeType, byteSize: 1024, width: 100, height: 100, altText: "Campus" }))
      .toMatchObject({ valid: false, field: "file" });
  }
  expect(validatePhotoByteSize(0).valid).toBe(false);
  expect(validatePhotoByteSize(PHOTO_MAX_BYTES).valid).toBe(true);
  expect(validatePhotoByteSize(PHOTO_MAX_BYTES + 1).valid).toBe(false);

  expect(validatePhotoDimensions(4000, 4000).valid).toBe(true);
  expect(validatePhotoDimensions(4001, 4000).valid).toBe(false);
  expect(validatePhotoDimensions(0, 100).valid).toBe(false);

  expect(validatePhotoAltText("   ").valid).toBe(false);
  expect(validatePhotoAltText("a".repeat(241)).valid).toBe(false);
  expect(validatePhotoAltText("Line 1\nLine 2").valid).toBe(false);
});
