import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { HomepageHeading } from "@/components/homepage-heading";

test("shows the published headline and university name", () => {
  render(<HomepageHeading name="Mindspire University" headline="How did you arrive at that conclusion?" />);

  expect(
    screen.getByRole("heading", { level: 1, name: "How did you arrive at that conclusion?" }),
  ).toBeVisible();
  expect(screen.getByText("Mindspire University")).toBeVisible();
});

test("renders headline markup as text", () => {
  const headline = '<script>alert("example")</script>';
  const { container } = render(<HomepageHeading name="Mindspire University" headline={headline} />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(headline);
  expect(container.querySelector("script")).toBeNull();
});
