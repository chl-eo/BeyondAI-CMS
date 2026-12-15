export const headlineLimit = 100;

export function validateHeadline(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false as const, message: "Enter a headline." };
  }
  const headline = value.trim();
  if (Array.from(headline).length > headlineLimit) {
    return { valid: false as const, message: "Use 100 characters or fewer." };
  }
  if (Array.from(headline).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    return { valid: false as const, message: "Use a single line of text for the headline." };
  }
  return { valid: true as const, headline };
}
