import { expect, test } from "vitest";
import {
  DEFAULT_HOMEPAGE_CONTENT,
  destinationHref,
  diffHomepageContent,
  normalizeHomepageContent,
  validateButtonAction,
  validateHomepageContent,
} from "@/features/homepage/content";

test("admissions and welcome buttons accept only Programs and Admissions with non-empty labels", () => {
  expect(validateButtonAction("  Explore programs  ", "Programs")).toEqual({
    valid: true, label: "Explore programs", destination: "Programs",
  });
  expect(validateButtonAction("Contact admissions", "Admissions")).toEqual({
    valid: true, label: "Contact admissions", destination: "Admissions",
  });
  expect(destinationHref("Programs")).toBe("#programs");
  expect(destinationHref("Admissions")).toBe("#admissions");

  expect(validateButtonAction("   ", "Programs")).toMatchObject({ valid: false, field: "label" });
  expect(validateButtonAction("a".repeat(61), "Admissions")).toMatchObject({ valid: false, field: "label" });
  for (const invalid of ["", null, undefined, "Home", "#programs", "https://external.example", "javascript:alert(1)"]) {
    expect(validateButtonAction("Apply now", invalid)).toMatchObject({ valid: false, field: "destination" });
  }
});

test("full homepage validation accepts trimmed 7-section snapshots and rejects missing fields or unknown keys", () => {
  const valid = validateHomepageContent({
    ...DEFAULT_HOMEPAGE_CONTENT,
    headline: "  École Mindspire  ",
    evidence: "  Schedule counts\nPassenger records  ",
    admissionsButtonLabel: "  Apply for autumn  ",
    admissionsButtonDestination: "Programs",
  });
  expect(valid.valid).toBe(true);
  if (valid.valid) {
    expect(valid.content.headline).toBe("École Mindspire");
    expect(valid.content.evidence).toBe("Schedule counts\nPassenger records");
    expect(valid.content.admissionsButtonDestination).toBe("Programs");
  }

  expect(validateHomepageContent({ ...DEFAULT_HOMEPAGE_CONTENT, unknownKey: "x" }).valid).toBe(false);
  expect(validateHomepageContent({ ...DEFAULT_HOMEPAGE_CONTENT, admissionsButtonDestination: "https://evil.example" }))
    .toMatchObject({ valid: false, field: "admissionsButtonDestination", section: "admissions" });
  expect(validateHomepageContent({ ...DEFAULT_HOMEPAGE_CONTENT, welcomeButtonLabel: "   " }))
    .toMatchObject({ valid: false, field: "welcomeButtonLabel", section: "welcome" });
  expect(validateHomepageContent({ ...DEFAULT_HOMEPAGE_CONTENT, campusPhotoAlt: "" }))
    .toMatchObject({ valid: false, field: "campusPhotoAlt", section: "campus" });
  expect(validateHomepageContent({ ...DEFAULT_HOMEPAGE_CONTENT, faqA3: "   " }))
    .toMatchObject({ valid: false, field: "faqA3", section: "faq" });
});

test("older headline-only snapshots normalize cleanly without losing the saved headline", () => {
  const normalized = normalizeHomepageContent("Legacy headline", null);
  expect(normalized.headline).toBe("Legacy headline");
  expect(normalized.welcomeButtonDestination).toBe("Programs");
  expect(normalized.admissionsButtonDestination).toBe("Admissions");

  const sanitized = normalizeHomepageContent("Saved headline", {
    admissionsButtonDestination: "https://invalid.example",
    programCs: "Custom CS question?",
  });
  expect(sanitized.headline).toBe("Saved headline");
  expect(sanitized.programCs).toBe("Custom CS question?");
  expect(sanitized.admissionsButtonDestination).toBe("Admissions");
});

test("diffHomepageContent reports every changed field with section metadata", () => {
  const updated = {
    ...DEFAULT_HOMEPAGE_CONTENT,
    headline: "New headline",
    admissionsButtonDestination: "Programs" as const,
    faqQ2: "Updated family question?",
  };
  const diffs = diffHomepageContent(updated, DEFAULT_HOMEPAGE_CONTENT);
  expect(diffs.map(d => d.key)).toEqual(["headline", "admissionsButtonDestination", "faqQ2"]);
  expect(diffs[1]).toMatchObject({
    sectionId: "admissions",
    before: "Admissions",
    after: "Programs",
  });
});

test("additional program courses validate cleanly, reject duplicates, and appear in reviewer diffs", () => {
  const withExtra = validateHomepageContent({
    ...DEFAULT_HOMEPAGE_CONTENT,
    extraPrograms: [
      {
        id: "course-ds",
        title: "  Data Science  ",
        degree: "  B.S. · Statistical modeling  ",
        description: "  Audit datasets and design transparent models.  ",
      },
    ],
  });
  expect(withExtra.valid).toBe(true);
  if (withExtra.valid) {
    expect(withExtra.content.extraPrograms).toEqual([
      {
        id: "course-ds",
        title: "Data Science",
        degree: "B.S. · Statistical modeling",
        description: "Audit datasets and design transparent models.",
      },
    ]);
    const diffs = diffHomepageContent(withExtra.content, DEFAULT_HOMEPAGE_CONTENT);
    expect(diffs).toEqual([
      expect.objectContaining({
        sectionId: "programs",
        key: "extraProgram:course-ds",
        before: "Not listed",
      }),
    ]);
  }

  expect(
    validateHomepageContent({
      ...DEFAULT_HOMEPAGE_CONTENT,
      extraPrograms: [
        { id: "course-dup", title: "computer science", degree: "B.S.", description: "Duplicate core program" },
      ],
    }),
  ).toMatchObject({ valid: false, field: "extraPrograms", section: "programs" });
});
