import { expect, test } from "vitest";
import { validateInquiryInput } from "@/features/inquiries/rules";

const submissionId = "00000000-0000-4000-8000-000000000001";

test("accepts allowlisted topics, valid email and 1 to 1,000 trimmed message characters", () => {
  for (const topic of ["Admissions", "Computer Science", "Psychology", "Business"]) {
    expect(validateInquiryInput({
      topic,
      email: "  Student@Example.COM ",
      message: " a ",
      submissionId,
    })).toEqual({
      valid: true,
      input: { topic, email: "student@example.com", message: "a", submissionId },
    });
  }
  expect(validateInquiryInput({
    topic: "Admissions",
    email: "family@example.com",
    message: "a".repeat(1000),
  }).valid).toBe(true);
});

test("rejects unknown topics, malformed emails, whitespace messages, 1,001 characters and extra fields", () => {
  expect(validateInquiryInput({ topic: "General", email: "a@b.co", message: "Hello" }))
    .toMatchObject({ valid: false, field: "topic" });
  for (const email of ["", "   ", "not-an-email", "a@b", "a@b.c", "a b@example.com"]) {
    expect(validateInquiryInput({ topic: "Admissions", email, message: "Hello" }))
      .toMatchObject({ valid: false, field: "email" });
  }
  expect(validateInquiryInput({ topic: "Admissions", email: "a@example.com", message: "   \n\t  " }))
    .toMatchObject({ valid: false, field: "message" });
  expect(validateInquiryInput({ topic: "Admissions", email: "a@example.com", message: "a".repeat(1001) }))
    .toMatchObject({ valid: false, field: "message" });
  expect(validateInquiryInput({ topic: "Admissions", email: "a@example.com", message: "Hello", handled: true }).valid).toBe(false);
});
