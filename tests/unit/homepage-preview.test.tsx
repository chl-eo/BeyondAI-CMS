import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { HomepagePreviewScreen } from "@/components/staff/homepage-preview";
import { DEFAULT_HOMEPAGE_CONTENT } from "@/features/homepage/content";
import type { HomepagePreview } from "@/server/homepage/preview";

const preview: HomepagePreview = {
  name: "Mindspire University",
  canSubmit: true,
  revision: {
    id: "00000000-0000-4000-8000-000000000002",
    number: 2,
    version: 3,
    headline: "A saved proposal",
    content: { ...DEFAULT_HOMEPAGE_CONTENT, headline: "A saved proposal" },
    welcomePhotoAssetId: null,
    photoAssetId: null,
    status: "DRAFT",
    baseRevisionId: "00000000-0000-4000-8000-000000000001",
    restoredFromNumber: null,
    savedAt: "2026-12-16T02:00:00.000Z",
    submission: null,
    feedback: null,
    approval: null,
    publication: null,
  },
  live: {
    id: "00000000-0000-4000-8000-000000000001",
    number: 1,
    version: 1,
    headline: "The live headline",
    content: { ...DEFAULT_HOMEPAGE_CONTENT, headline: "The live headline" },
    welcomePhotoAssetId: null,
    photoAssetId: null,
    status: "PUBLISHED",
    baseRevisionId: null,
    restoredFromNumber: null,
    savedAt: "2026-12-15T02:00:00.000Z",
    submission: null,
    feedback: null,
    approval: null,
    publication: null,
  },
};

beforeAll(() => {
  // jsdom supplies no native dialog methods. Keyboard and focus behavior is checked in Chromium.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event("close")); } },
  });
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });

test("live and saved controls identify the iframe content and mobile uses a real viewport", () => {
  render(<HomepagePreviewScreen preview={preview} canSubmit returnPath="/staff/homepage" />);
  const frame = screen.getByTitle("Homepage preview");
  expect(frame).toHaveAttribute("src", `/staff/homepage/preview/${preview.revision.id}/content?version=3`);
  fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
  expect(frame).toHaveClass("w-[390px]");
  fireEvent.click(screen.getByRole("button", { name: "Live 1" }));
  expect(frame).toHaveAttribute("src", `/staff/homepage/preview/${preview.live!.id}/content?version=1`);
  expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
});

test("opening and cancelling confirmation does not submit", () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<HomepagePreviewScreen preview={preview} canSubmit returnPath="/staff/homepage" />);
  fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));
  const dialog = screen.getByRole("dialog", { name: "Submit for review?" });
  expect(within(dialog).getByText("A saved proposal")).toBeInTheDocument();
  expect(within(dialog).getByText("The live headline")).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("submission sends the saved reference and locks the screen after server confirmation", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    kind: "submitted", revisionId: preview.revision.id, version: 3,
    actorName: "Test Editor", submittedAt: "2026-12-16T03:00:00.000Z",
  }));
  render(<HomepagePreviewScreen preview={preview} canSubmit returnPath="/staff/homepage" />);
  fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit revision 2" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ revisionId: preview.revision.id, version: 3, confirmed: true });
  expect(screen.getByText("In review · This revision is locked.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
});

test("a stale confirmation requires reopening preview instead of submitting another version", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}, { status: 409 }));
  render(<HomepagePreviewScreen preview={preview} canSubmit returnPath="/staff/homepage" />);
  fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit revision 2" }));
  await screen.findByText("This preview is out of date. Reopen the homepage editor and preview the saved revision again.");
  expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
});

test("a failed submission keeps confirmation available for a safe retry", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Connection lost"));
  render(<HomepagePreviewScreen preview={preview} canSubmit returnPath="/staff/homepage" />);
  fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit revision 2" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("dialog", { name: "Submit for review?" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Submit revision 2" })).toBeEnabled();
});

test("reviewers and frozen revisions do not receive a submission control", () => {
  const { rerender } = render(<HomepagePreviewScreen preview={preview} canSubmit={false} returnPath="/staff/reviewer" />);
  expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
  rerender(<HomepagePreviewScreen preview={{ ...preview, revision: { ...preview.revision, status: "IN_REVIEW" } }} canSubmit returnPath="/staff/homepage" />);
  expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
});
