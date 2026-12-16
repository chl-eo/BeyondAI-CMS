import { expect, test } from "vitest";
import {
  selectPublicAnnouncements,
  validateAnnouncementContent,
  validateAnnouncementWithdraw,
} from "@/features/announcements/rules";

test("rejects empty or whitespace titles and enforces 239, 240 and 241 summary boundaries", () => {
  expect(validateAnnouncementContent("   ", "Valid summary")).toMatchObject({ valid: false, field: "title" });
  expect(validateAnnouncementContent("Open day", "   ")).toMatchObject({ valid: false, field: "summary" });
  expect(validateAnnouncementContent("Open day", "a".repeat(239)).valid).toBe(true);
  expect(validateAnnouncementContent("Open day", "a".repeat(240)).valid).toBe(true);
  expect(validateAnnouncementContent("Open day", "a".repeat(241))).toMatchObject({ valid: false, field: "summary" });
});

test("public announcement selection returns the newest three published notices with ID tie-breaking and excludes drafts and withdrawn notices", () => {
  const sameTime = "2026-12-16T04:00:00.000Z";
  const selected = selectPublicAnnouncements([
    { id: "00000000-0000-4000-8000-000000000001", title: "Oldest", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-15T01:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000002", title: "Tie lower", summary: "s", status: "PUBLISHED", publishedAt: sameTime, withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000009", title: "Tie higher", summary: "s", status: "PUBLISHED", publishedAt: sameTime, withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000005", title: "Middle", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-16T02:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000010", title: "Draft newest", summary: "s", status: "DRAFT", publishedAt: "2026-12-16T05:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000011", title: "Approved newest", summary: "s", status: "APPROVED", publishedAt: "2026-12-16T05:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000012", title: "Withdrawn newest", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-16T06:00:00.000Z", withdrawnAt: "2026-12-16T06:05:00.000Z" },
  ]);

  expect(selected.map(item => item.title)).toEqual(["Tie higher", "Tie lower", "Middle"]);
  expect(selectPublicAnnouncements([])).toEqual([]);
});

test("withdrawal requires explicit confirmation and a non-empty reason", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const revId = "00000000-0000-4000-8000-000000000002";
  expect(validateAnnouncementWithdraw({
    announcementId: id, expectedLiveRevisionId: revId, reason: "  Schedule cancelled  ", confirmed: true,
  })).toEqual({
    valid: true,
    input: { announcementId: id, expectedLiveRevisionId: revId, reason: "Schedule cancelled" },
  });
  expect(validateAnnouncementWithdraw({
    announcementId: id, expectedLiveRevisionId: revId, reason: "   ", confirmed: true,
  })).toMatchObject({ valid: false, field: "reason" });
  expect(validateAnnouncementWithdraw({
    announcementId: id, expectedLiveRevisionId: revId, reason: "Valid reason", confirmed: false,
  }).valid).toBe(false);
});
