import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { HeadlineEditor } from "@/components/staff/headline-editor";
import { DEFAULT_HOMEPAGE_CONTENT } from "@/features/homepage/content";
import type { HeadlineDraft } from "@/features/homepage/draft";

const draft: HeadlineDraft = {
  id: "00000000-0000-4000-8000-000000000001",
  number: 2,
  version: 1,
  headline: "The saved headline",
  content: { ...DEFAULT_HOMEPAGE_CONTENT, headline: "The saved headline" },
  updatedAt: "2026-12-16T02:00:00.000Z",
};
afterEach(() => vi.restoreAllMocks());

test("invalid headlines stay in the form and are never submitted", () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<HeadlineEditor initialDraft={draft} />);
  const field = screen.getByLabelText("Headline");
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
  fireEvent.change(field, { target: { value: " " } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a headline.");
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: "a".repeat(101) } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(screen.getByRole("alert")).toHaveTextContent("100 characters");
  expect(fetch).not.toHaveBeenCalled();
});

test("a successful save uses the returned trimmed text and new version", async () => {
  const saved = {
    ...draft,
    version: 2,
    headline: "A new headline",
    content: { ...draft.content, headline: "A new headline" },
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ draft: saved }));
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "  A new headline  " } });
  expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  await waitFor(() => expect(screen.getByLabelText("Headline")).toHaveValue(saved.headline));
  expect(screen.getByText("Revision 2 · Version 2")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
  const payload = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(payload.revisionId).toBe(draft.id);
  expect(payload.version).toBe(1);
  expect(payload.headline).toBe("  A new headline  ");
  expect(payload.content.headline).toBe("  A new headline  ");
});

test("a conflict keeps the input and waits for an explicit choice before another save", async () => {
  const latest = {
    ...draft,
    version: 2,
    headline: "Saved in another tab",
    content: { ...draft.content, headline: "Saved in another tab" },
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ draft: latest }, { status: 409 }));
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "My unsaved edit" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  await screen.findByRole("region", { name: "Draft conflict" });
  expect(screen.getByLabelText("Headline")).toHaveValue("My unsaved edit");
  expect(screen.getByText(latest.headline)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Keep my edit" }));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
  fetch.mockResolvedValue(Response.json({
    draft: { ...latest, version: 3, headline: "My unsaved edit", content: { ...latest.content, headline: "My unsaved edit" } },
  }));
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  await waitFor(() => expect(screen.getByText("Revision 2 · Version 3")).toBeInTheDocument());
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).version).toBe(2);
});

test("choosing the saved draft replaces the local text without writing", async () => {
  const latest = {
    ...draft,
    version: 2,
    headline: "Latest saved value",
    content: { ...draft.content, headline: "Latest saved value" },
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ draft: latest }, { status: 409 }));
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Local text" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  fireEvent.click(await screen.findByRole("button", { name: "Use saved draft" }));
  expect(screen.getByLabelText("Headline")).toHaveValue(latest.headline);
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([401, 403, 500])("a failed save (%s) preserves the local text", async status => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}, { status }));
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Keep this text" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled());
  expect(screen.getByLabelText("Headline")).toHaveValue("Keep this text");
  expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  if (status === 401) expect(screen.getByRole("link", { name: "Sign in in a new tab" })).toHaveAttribute("target", "_blank");
});

test("typing and duplicate submission are blocked until the save finishes", async () => {
  let finish!: (response: Response) => void;
  vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Pending headline" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(screen.getByLabelText("Headline")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await act(async () => finish(Response.json({
    draft: { ...draft, version: 2, headline: "Pending headline", content: { ...draft.content, headline: "Pending headline" } },
  })));
  expect(screen.getByLabelText("Headline")).toBeEnabled();
});

test("preview opens only the saved version and is disabled for unsaved text", () => {
  render(<HeadlineEditor initialDraft={draft} />);
  expect(screen.getByRole("link", { name: "Preview" })).toHaveAttribute("href", `/staff/homepage/preview/${draft.id}?version=1`);
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Not saved yet" } });
  expect(screen.queryByRole("link", { name: "Preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
});

test("switching between all seven sections preserves unsaved edits and validates across sections", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<HeadlineEditor initialDraft={draft} />);

  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Updated opening headline" } });
  fireEvent.click(screen.getByRole("button", { name: "Classroom" }));
  fireEvent.change(screen.getByLabelText("Evidence"), { target: { value: "Updated bus passenger evidence" } });

  // Switch via mobile picker to FAQ and edit a question
  fireEvent.change(screen.getByLabelText("Section"), { target: { value: "faq" } });
  fireEvent.change(screen.getByLabelText("First question"), { target: { value: " " } });

  // Switch to Portfolio and try to save — should jump back to FAQ and show error
  fireEvent.click(screen.getByRole("button", { name: "Portfolio" }));
  fireEvent.change(screen.getByLabelText("First draft"), { target: { value: "Updated portfolio draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  expect(screen.getByRole("heading", { level: 2, name: "FAQ" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("FAQ: First question is required.");
  expect(fetch).not.toHaveBeenCalled();

  // Fix FAQ and confirm edits from Welcome, Classroom and Portfolio are all preserved in one save
  fireEvent.change(screen.getByLabelText("First question"), { target: { value: "How is progress reviewed?" } });
  const expectedContent = {
    ...draft.content,
    headline: "Updated opening headline",
    evidence: "Updated bus passenger evidence",
    portfolioFirst: "Updated portfolio draft",
    faqQ1: "How is progress reviewed?",
  };
  fetch.mockResolvedValue(Response.json({ draft: { ...draft, version: 2, headline: expectedContent.headline, content: expectedContent } }));
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  await waitFor(() => expect(screen.getByText("Revision 2 · Version 2")).toBeInTheDocument());
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).content).toEqual(expectedContent);
});

test("each program card Save button enables and saves only that individual program", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      draft: {
        ...draft,
        version: 2,
        content: { ...draft.content, programCs: "Updated CS program description." },
      },
    }),
  );
  render(<HeadlineEditor initialDraft={draft} />);
  fireEvent.click(screen.getByRole("button", { name: "Programs" }));

  const saveButtons = screen.getAllByRole("button", { name: "Save" });
  expect(saveButtons).toHaveLength(3);
  saveButtons.forEach(btn => expect(btn).toBeDisabled());

  // Edit Computer Science and Psychology, then click ONLY Computer Science's Save button.
  fireEvent.change(screen.getByLabelText("Computer Science description"), {
    target: { value: "Updated CS program description." },
  });
  expect(saveButtons[0]).toBeEnabled();
  expect(saveButtons[1]).toBeDisabled();
  expect(saveButtons[2]).toBeDisabled();

  fireEvent.change(screen.getByLabelText("Psychology description"), {
    target: { value: "Unsaved Psychology edit." },
  });
  expect(saveButtons[1]).toBeEnabled();
  expect(saveButtons[2]).toBeDisabled();

  fireEvent.click(saveButtons[0]);
  await waitFor(() => expect(screen.getByText("Revision 2 · Version 2")).toBeInTheDocument());

  // Only Computer Science was sent to the server; Psychology's unsaved edit stayed local and dirty!
  const sentPayload = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(sentPayload.content.programCs).toBe("Updated CS program description.");
  expect(sentPayload.content.programPsych).toBe(draft.content.programPsych);
  expect(screen.getByLabelText("Psychology description")).toHaveValue("Unsaved Psychology edit.");
  expect(saveButtons[0]).toBeDisabled();
  expect(saveButtons[1]).toBeEnabled();
});
