import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Homepage } from "@/components/homepage";
import { DEFAULT_HOMEPAGE_CONTENT } from "@/features/homepage/content";

beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event("close")); } },
  });
});
afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

test("renders classroom before programs, valid anchors, FAQ and safe plain text", () => {
  const xss = '<script>alert("xss")</script>';
  const content = {
    ...DEFAULT_HOMEPAGE_CONTENT,
    headline: xss,
    evidence: `Evidence ${xss}`,
    programCs: `CS ${xss}`,
    welcomeButtonDestination: "Admissions" as const,
    admissionsButtonDestination: "Programs" as const,
  };
  const { container } = render(<Homepage name="Mindspire University" headline={xss} content={content} />);

  const classSection = container.querySelector("#class");
  const programsSection = container.querySelector("#programs");
  expect(classSection).not.toBeNull();
  expect(programsSection).not.toBeNull();
  expect(Boolean(classSection!.compareDocumentPosition(programsSection!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

  expect(screen.getByRole("link", { name: content.welcomeButtonLabel })).toHaveAttribute("href", "#admissions");
  expect(screen.getByRole("link", { name: content.admissionsButtonLabel })).toHaveAttribute("href", "#programs");
  expect(screen.getByText("What evidence did the class use?")).toBeInTheDocument();
  expect(screen.getByText(content.faqQ1)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Staff sign-in" })).toHaveAttribute("href", "/staff/sign-in");
  expect(container.querySelector("script")).toBeNull();
});

test("portfolio dialog opens, displays all three stages and returns focus on close", () => {
  render(<Homepage name="Mindspire University" headline={DEFAULT_HOMEPAGE_CONTENT.headline} content={DEFAULT_HOMEPAGE_CONTENT} />);
  const trigger = screen.getByRole("button", { name: "View student portfolio" });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Student portfolio" });
  expect(dialog).toBeInTheDocument();
  expect(screen.getByText(DEFAULT_HOMEPAGE_CONTENT.portfolioFirst)).toBeInTheDocument();
  expect(screen.getByText(DEFAULT_HOMEPAGE_CONTENT.portfolioPeer)).toBeInTheDocument();
  expect(screen.getByText(DEFAULT_HOMEPAGE_CONTENT.portfolioRevision)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

test("preview mode hides the staff sign-in link in the footer", () => {
  render(<Homepage name="Mindspire University" headline={DEFAULT_HOMEPAGE_CONTENT.headline} content={DEFAULT_HOMEPAGE_CONTENT} isPreview />);
  expect(screen.queryByRole("link", { name: "Staff sign-in" })).not.toBeInTheDocument();
});

test("contact admissions button opens university contact details dialog and returns focus on close", () => {
  render(<Homepage name="Mindspire University" headline={DEFAULT_HOMEPAGE_CONTENT.headline} content={DEFAULT_HOMEPAGE_CONTENT} />);
  const trigger = screen.getByRole("button", { name: DEFAULT_HOMEPAGE_CONTENT.admissionsButtonLabel });
  fireEvent.click(trigger);

  const dialog = screen.getByRole("dialog", { name: "University contact details" });
  expect(dialog).toBeInTheDocument();
  expect(screen.getByText("admissions@mindspire-u.edu.ph")).toBeInTheDocument();
  expect(screen.getByText("Official domain: mindspire-u.edu.ph")).toBeInTheDocument();
  expect(screen.getByText(/\+63 \(02\) 8555-0194/)).toBeInTheDocument();
  expect(screen.getByText(/Manila, Philippines/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Back to page" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

test("renders additional published program courses with inquiry triggers", () => {
  render(
    <Homepage
      name="Mindspire University"
      headline={DEFAULT_HOMEPAGE_CONTENT.headline}
      content={{
        ...DEFAULT_HOMEPAGE_CONTENT,
        extraPrograms: [
          {
            id: "course-ds",
            degree: "B.S. · Statistical modeling",
            title: "Data Science",
            description: "Analyze public datasets and test assumptions with reproducible notebooks.",
          },
        ],
      }}
    />,
  );
  expect(screen.getByRole("heading", { level: 3, name: "Data Science" })).toBeInTheDocument();
  expect(screen.getByText("B.S. · Statistical modeling")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ask about Data Science" })).toBeInTheDocument();
});
