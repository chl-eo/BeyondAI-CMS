import { isRevisionId } from "../homepage/revision";

export const INQUIRY_TOPICS = ["Admissions", "Computer Science", "Psychology", "Business"] as const;
export type InquiryTopic = string;

export const INQUIRY_EMAIL_LIMIT = 254;
export const INQUIRY_MESSAGE_LIMIT = 1000;

export function isInquiryTopic(value: unknown, allowedTopics: readonly string[] = INQUIRY_TOPICS): value is InquiryTopic {
  return typeof value === "string" && allowedTopics.includes(value);
}

function hasDisallowedControlChars(text: string, allowNewlines: boolean) {
  return Array.from(text).some(character => {
    const code = character.charCodeAt(0);
    if (allowNewlines && (code === 10 || code === 13)) return false;
    return code < 32 || code === 127;
  });
}

export function validateInquiryEmail(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter a reply email address." };
  }
  const email = value.trim();
  if (email.length > INQUIRY_EMAIL_LIMIT || hasDisallowedControlChars(email, false) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { valid: false as const, message: "Enter a valid reply email address." };
  }
  return { valid: true as const, email: email.toLowerCase() };
}

export function validateInquiryMessage(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter your question or message." };
  }
  const message = value.trim();
  if (Array.from(message).length > INQUIRY_MESSAGE_LIMIT) {
    return { valid: false as const, message: "Keep your message within 1,000 characters." };
  }
  if (hasDisallowedControlChars(message, true)) {
    return { valid: false as const, message: "Message contains invalid control characters." };
  }
  return { valid: true as const, message };
}

export type ValidatedInquiryInput = {
  topic: InquiryTopic;
  email: string;
  message: string;
  submissionId: string | null;
};

export function validateInquiryInput(
  value: unknown,
  allowedTopics: readonly string[] = INQUIRY_TOPICS,
):
  | { valid: true; input: ValidatedInquiryInput }
  | { valid: false; message: string; field?: "topic" | "email" | "message" } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Check the form fields and try again." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["topic", "email", "message", "submissionId"].includes(key))) {
    return { valid: false, message: "The inquiry request contains unrecognized fields." };
  }
  if (!isInquiryTopic(input.topic, allowedTopics)) {
    return { valid: false, field: "topic", message: "Choose a topic from the list." };
  }
  const email = validateInquiryEmail(input.email);
  if (!email.valid) return { valid: false, field: "email", message: email.message };
  const message = validateInquiryMessage(input.message);
  if (!message.valid) return { valid: false, field: "message", message: message.message };

  let submissionId: string | null = null;
  if (input.submissionId !== undefined && input.submissionId !== null && input.submissionId !== "") {
    if (!isRevisionId(input.submissionId)) {
      return { valid: false, message: "The inquiry request identifier is invalid." };
    }
    submissionId = input.submissionId;
  }

  return {
    valid: true,
    input: {
      topic: input.topic,
      email: email.email,
      message: message.message,
      submissionId,
    },
  };
}
