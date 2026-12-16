import { expect, test } from "vitest";
import {
  extractAnnouncementMediaIds,
  sanitizeAnnouncementHtml,
  toPublicAnnouncementHtml,
  toStaffAnnouncementHtml,
} from "@/features/announcements/rich-text";
import {
  PUBLIC_ANNOUNCEMENT_LIMIT,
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

test("public announcement selection returns up to five newest published notices with ID tie-breaking and excludes drafts and withdrawn notices", () => {
  expect(PUBLIC_ANNOUNCEMENT_LIMIT).toBe(5);
  const sameTime = "2026-12-16T04:00:00.000Z";
  const selected = selectPublicAnnouncements([
    { id: "00000000-0000-4000-8000-000000000001", title: "Oldest excluded", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-13T01:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000002", title: "Tie lower", summary: "s", status: "PUBLISHED", publishedAt: sameTime, withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000009", title: "Tie higher", summary: "s", status: "PUBLISHED", publishedAt: sameTime, withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000005", title: "Third", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-16T02:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000006", title: "Fourth", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-15T02:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000007", title: "Fifth", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-14T02:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000010", title: "Draft newest", summary: "s", status: "DRAFT", publishedAt: "2026-12-16T05:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000011", title: "Approved newest", summary: "s", status: "APPROVED", publishedAt: "2026-12-16T05:00:00.000Z", withdrawnAt: null },
    { id: "00000000-0000-4000-8000-000000000012", title: "Withdrawn newest", summary: "s", status: "PUBLISHED", publishedAt: "2026-12-16T06:00:00.000Z", withdrawnAt: "2026-12-16T06:05:00.000Z" },
  ]);

  expect(selected.map(item => item.title)).toEqual(["Tie higher", "Tie lower", "Third", "Fourth", "Fifth"]);
  expect(selectPublicAnnouncements([])).toEqual([]);
});

test("full information HTML sanitization preserves safe formatting and internal images while stripping scripts and external images", () => {
  const assetId = "11111111-2222-4333-8444-555555555555";
  const dirty = [
    '<h2 style="text-align: center; color: red;">Event Details</h2>',
    '<p style="text-align: right;">Bring your <strong>notebook</strong> and <em>questions</em>.</p>',
    '<ul><li>Room 204</li><li>Open Q&amp;A</li></ul>',
    `<img src="/api/staff/media/${assetId}" alt="Seminar hall" onerror="alert(1)" />`,
    '<img src="https://evil.example/tracker.png" alt="Blocked" />',
    '<script>alert("xss")</script>',
  ].join("");

  const clean = sanitizeAnnouncementHtml(dirty);
  expect(clean).toContain("<h2");
  expect(clean).toContain("text-align:center");
  expect(clean).not.toContain("color:red");
  expect(clean).toContain("<strong>notebook</strong>");
  expect(clean).toContain("<ul><li>Room 204</li>");
  expect(clean).toContain(`/api/media/public/${assetId}`);
  expect(clean).not.toContain("evil.example");
  expect(clean).not.toContain("<script");
  expect(clean).not.toContain("onerror");
  expect(extractAnnouncementMediaIds(clean)).toEqual([assetId]);
  expect(toStaffAnnouncementHtml(clean)).toContain(`/api/staff/media/${assetId}`);
  expect(toPublicAnnouncementHtml(toStaffAnnouncementHtml(clean))).toContain(`/api/media/public/${assetId}`);

  const validated = validateAnnouncementContent("Open day", "Short summary", dirty);
  expect(validated.valid).toBe(true);
  if (validated.valid) {
    expect(validated.fullContent).toBe(clean);
  }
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
