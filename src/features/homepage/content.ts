import { headlineLimit, validateHeadline } from "./headline";

export const HOMEPAGE_DESTINATIONS = ["Programs", "Admissions"] as const;
export type HomepageDestination = (typeof HOMEPAGE_DESTINATIONS)[number];

export function isHomepageDestination(value: unknown): value is HomepageDestination {
  return typeof value === "string" && (HOMEPAGE_DESTINATIONS as readonly string[]).includes(value);
}

export function destinationHref(destination: HomepageDestination) {
  return destination === "Programs" ? "#programs" : "#admissions";
}

export type HomepageContent = {
  headline: string;
  tagline: string;
  intro: string;
  welcomeButtonLabel: string;
  welcomeButtonDestination: HomepageDestination;
  welcomePhotoAlt: string;
  observation: string;
  assumption: string;
  decision: string;
  evidence: string;
  curriculum: string;
  programCs: string;
  programPsych: string;
  programBusiness: string;
  campus: string;
  campusPhotoAlt: string;
  portfolioFirst: string;
  portfolioPeer: string;
  portfolioRevision: string;
  admissionsSteps: string;
  admissionsButtonLabel: string;
  admissionsButtonDestination: HomepageDestination;
  faqQ1: string;
  faqA1: string;
  faqQ2: string;
  faqA2: string;
  faqQ3: string;
  faqA3: string;
};

export type HomepageContentKey = keyof HomepageContent;

export type HomepageSectionId =
  | "welcome"
  | "classroom"
  | "programs"
  | "campus"
  | "portfolio"
  | "admissions"
  | "faq";

export type HomepageFieldMeta = {
  key: HomepageContentKey;
  label: string;
  kind: "text" | "textarea" | "destination";
  maxLength?: number;
  help?: string;
};

export type HomepageSectionMeta = {
  id: HomepageSectionId;
  title: string;
  fields: readonly HomepageFieldMeta[];
};

export const HOMEPAGE_SECTIONS: readonly HomepageSectionMeta[] = [
  {
    id: "welcome",
    title: "Welcome",
    fields: [
      { key: "headline", label: "Headline", kind: "text", maxLength: headlineLimit, help: "1–100 characters. Leading and trailing spaces are trimmed." },
      { key: "tagline", label: "Tagline", kind: "textarea", maxLength: 200 },
      { key: "intro", label: "Description", kind: "textarea", maxLength: 400 },
      { key: "welcomeButtonLabel", label: "Welcome button label", kind: "text", maxLength: 60 },
      { key: "welcomeButtonDestination", label: "Welcome button destination", kind: "destination" },
      { key: "welcomePhotoAlt", label: "Welcome photo alternative text", kind: "text", maxLength: 240 },
    ],
  },
  {
    id: "classroom",
    title: "Classroom",
    fields: [
      { key: "observation", label: "Observation", kind: "textarea", maxLength: 400 },
      { key: "assumption", label: "Assumption", kind: "textarea", maxLength: 400 },
      { key: "decision", label: "Revised decision", kind: "textarea", maxLength: 400 },
      { key: "evidence", label: "Evidence", kind: "textarea", maxLength: 600 },
    ],
  },
  {
    id: "programs",
    title: "Programs",
    fields: [
      { key: "curriculum", label: "Curriculum", kind: "textarea", maxLength: 400 },
      { key: "programCs", label: "Computer Science", kind: "textarea", maxLength: 240 },
      { key: "programPsych", label: "Psychology", kind: "textarea", maxLength: 240 },
      { key: "programBusiness", label: "Business", kind: "textarea", maxLength: 240 },
    ],
  },
  {
    id: "campus",
    title: "Campus life",
    fields: [
      { key: "campus", label: "Learning environment", kind: "textarea", maxLength: 500 },
      { key: "campusPhotoAlt", label: "Photo alternative text", kind: "text", maxLength: 240 },
    ],
  },
  {
    id: "portfolio",
    title: "Portfolio",
    fields: [
      { key: "portfolioFirst", label: "First draft", kind: "textarea", maxLength: 400 },
      { key: "portfolioPeer", label: "Peer feedback", kind: "textarea", maxLength: 400 },
      { key: "portfolioRevision", label: "Revised conclusion", kind: "textarea", maxLength: 400 },
    ],
  },
  {
    id: "admissions",
    title: "Admissions",
    fields: [
      { key: "admissionsSteps", label: "Admissions steps", kind: "textarea", maxLength: 400 },
      { key: "admissionsButtonLabel", label: "Admissions button label", kind: "text", maxLength: 60 },
      { key: "admissionsButtonDestination", label: "Admissions button destination", kind: "destination" },
    ],
  },
  {
    id: "faq",
    title: "FAQ",
    fields: [
      { key: "faqQ1", label: "First question", kind: "text", maxLength: 160 },
      { key: "faqA1", label: "First answer", kind: "textarea", maxLength: 500 },
      { key: "faqQ2", label: "Second question", kind: "text", maxLength: 160 },
      { key: "faqA2", label: "Second answer", kind: "textarea", maxLength: 500 },
      { key: "faqQ3", label: "Third question", kind: "text", maxLength: 160 },
      { key: "faqA3", label: "Third answer", kind: "textarea", maxLength: 500 },
    ],
  },
] as const;

export const DEFAULT_HOMEPAGE_CONTENT: HomepageContent = {
  headline: "How did you arrive at that conclusion?",
  tagline: "Trace your thinking. Test one assumption. See where it leads.",
  intro: "At Mindspire University, students learn to explain the steps behind an answer and find the one worth changing.",
  welcomeButtonLabel: "Explore programs",
  welcomeButtonDestination: "Programs",
  welcomePhotoAlt: "Mindspire University campus building and courtyard.",
  observation: "The 8 AM buses are full. Students at the last stop miss the start of class.",
  assumption: "Buying more buses assumes that all morning classes must start at the same time.",
  decision: "Stagger two start times. Measure waits and missed classes before buying buses.",
  evidence: "The class compared passenger counts with lecture schedules. Later buses still had seats, so the students proposed a trial.",
  curriculum: "Every student completes a common first-year reasoning studio before deepening into their major.",
  programCs: "Design dependable software, audit failure modes in lab critiques, and build public-interest tools.",
  programPsych: "Run empirical studies, challenge behavioral assumptions, and communicate findings clearly to families.",
  programBusiness: "Evaluate real organizational tradeoffs with transparent models, case debates, and field capstones.",
  campus: "In weekly seminars and labs, students make a claim, show their evidence and revise their work with classmates and faculty.",
  campusPhotoAlt: "Students comparing class schedules in a seminar.",
  portfolioFirst: "Our bus is full every morning. We need another bus.",
  portfolioPeer: "How many seats are empty on the next bus?",
  portfolioRevision: "Later buses have space. Move two classes back and measure the wait.",
  admissionsSteps: "Choose a program, check its entry requirements and ask about the next intake.",
  admissionsButtonLabel: "Contact admissions",
  admissionsButtonDestination: "Admissions",
  faqQ1: "How do teachers assess progress?",
  faqA1: "Faculty review the quality of evidence, clarity of reasoning and response to feedback in a student portfolio.",
  faqQ2: "Can families visit a class?",
  faqA2: "Ask admissions about a seminar visit or a guided tour.",
  faqQ3: "What do I need to apply?",
  faqA3: "Choose a program and request its current application checklist.",
};

const ALL_KEYS = Object.keys(DEFAULT_HOMEPAGE_CONTENT) as HomepageContentKey[];

function hasDisallowedControlChars(text: string, allowNewlines: boolean) {
  return Array.from(text).some(character => {
    const code = character.charCodeAt(0);
    if (allowNewlines && (code === 10 || code === 13)) return false;
    return code < 32 || code === 127;
  });
}

export function validateButtonAction(labelValue: unknown, destinationValue: unknown, fieldPrefix = "Button") {
  if (typeof labelValue !== "string" || !labelValue.trim()) {
    return { valid: false as const, field: "label" as const, message: `Enter a ${fieldPrefix.toLowerCase()} label.` };
  }
  const label = labelValue.trim();
  if (Array.from(label).length > 60) {
    return { valid: false as const, field: "label" as const, message: "Use 60 characters or fewer for the button label." };
  }
  if (hasDisallowedControlChars(label, false)) {
    return { valid: false as const, field: "label" as const, message: "Use a single line of text for the button label." };
  }
  if (!isHomepageDestination(destinationValue)) {
    return { valid: false as const, field: "destination" as const, message: "Choose Programs or Admissions as the destination." };
  }
  return { valid: true as const, label, destination: destinationValue };
}

export function normalizeHomepageContent(headline: string, rawContent: unknown): HomepageContent {
  const result: HomepageContent = { ...DEFAULT_HOMEPAGE_CONTENT };
  if (rawContent && typeof rawContent === "object" && !Array.isArray(rawContent)) {
    const source = rawContent as Record<string, unknown>;
    for (const key of ALL_KEYS) {
      const value = source[key];
      if (key === "welcomeButtonDestination" || key === "admissionsButtonDestination") {
        if (isHomepageDestination(value)) result[key] = value;
      } else if (typeof value === "string" && value.trim()) {
        result[key] = value;
      }
    }
  }
  result.headline = headline;
  return result;
}

export type HomepageContentValidation =
  | { valid: true; content: HomepageContent }
  | { valid: false; message: string; field?: HomepageContentKey; section?: HomepageSectionId };

export function validateHomepageContent(value: unknown): HomepageContentValidation {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, message: "Homepage content is invalid. Reload the editor and try again." };
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !ALL_KEYS.includes(key as HomepageContentKey))) {
    return { valid: false, message: "Homepage content contains unrecognized fields." };
  }

  const cleaned: Partial<HomepageContent> = {};

  for (const section of HOMEPAGE_SECTIONS) {
    for (const field of section.fields) {
      const raw = input[field.key];
      if (field.key === "headline") {
        const headline = validateHeadline(raw);
        if (!headline.valid) {
          return { valid: false, message: headline.message, field: "headline", section: "welcome" };
        }
        cleaned.headline = headline.headline;
        continue;
      }
      if (field.kind === "destination") {
        if (!isHomepageDestination(raw)) {
          return {
            valid: false,
            message: `${section.title}: Choose Programs or Admissions as the destination.`,
            field: field.key,
            section: section.id,
          };
        }
        cleaned[field.key as "welcomeButtonDestination" | "admissionsButtonDestination"] = raw;
        continue;
      }
      if (typeof raw !== "string" || !raw.trim()) {
        return {
          valid: false,
          message: `${section.title}: ${field.label} is required.`,
          field: field.key,
          section: section.id,
        };
      }
      const trimmed = raw.trim();
      const maxLength = field.maxLength ?? 400;
      if (Array.from(trimmed).length > maxLength) {
        return {
          valid: false,
          message: `${section.title}: ${field.label} must be ${maxLength} characters or fewer.`,
          field: field.key,
          section: section.id,
        };
      }
      const allowNewlines = field.kind === "textarea";
      if (hasDisallowedControlChars(trimmed, allowNewlines)) {
        return {
          valid: false,
          message: `${section.title}: ${field.label} contains invalid characters.`,
          field: field.key,
          section: section.id,
        };
      }
      (cleaned as Record<string, string>)[field.key] = trimmed;
    }
  }

  // Validate paired button labels and destinations together.
  const welcomeButton = validateButtonAction(cleaned.welcomeButtonLabel, cleaned.welcomeButtonDestination, "Welcome button");
  if (!welcomeButton.valid) {
    return {
      valid: false,
      message: `Welcome: ${welcomeButton.message}`,
      field: welcomeButton.field === "label" ? "welcomeButtonLabel" : "welcomeButtonDestination",
      section: "welcome",
    };
  }
  const admissionsButton = validateButtonAction(cleaned.admissionsButtonLabel, cleaned.admissionsButtonDestination, "Admissions button");
  if (!admissionsButton.valid) {
    return {
      valid: false,
      message: `Admissions: ${admissionsButton.message}`,
      field: admissionsButton.field === "label" ? "admissionsButtonLabel" : "admissionsButtonDestination",
      section: "admissions",
    };
  }

  return { valid: true, content: cleaned as HomepageContent };
}

export type HomepageFieldDiff = {
  sectionId: HomepageSectionId;
  sectionTitle: string;
  key: HomepageContentKey;
  label: string;
  before: string;
  after: string;
};

export function diffHomepageContent(proposed: HomepageContent, baseline: HomepageContent | null): HomepageFieldDiff[] {
  const diffs: HomepageFieldDiff[] = [];
  for (const section of HOMEPAGE_SECTIONS) {
    for (const field of section.fields) {
      const after = proposed[field.key];
      const before = baseline ? baseline[field.key] : "";
      if (after !== before) {
        diffs.push({
          sectionId: section.id,
          sectionTitle: section.title,
          key: field.key,
          label: field.label,
          before,
          after,
        });
      }
    }
  }
  return diffs;
}

export function findFieldSection(key: HomepageContentKey): HomepageSectionId {
  for (const section of HOMEPAGE_SECTIONS) {
    if (section.fields.some(field => field.key === key)) return section.id;
  }
  return "welcome";
}
