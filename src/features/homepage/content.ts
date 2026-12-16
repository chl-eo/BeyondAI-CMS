import { headlineLimit, validateHeadline } from "./headline";

export const HOMEPAGE_DESTINATIONS = ["Programs", "Admissions"] as const;
export type HomepageDestination = (typeof HOMEPAGE_DESTINATIONS)[number];

export function isHomepageDestination(value: unknown): value is HomepageDestination {
  return typeof value === "string" && (HOMEPAGE_DESTINATIONS as readonly string[]).includes(value);
}

export function destinationHref(destination: HomepageDestination) {
  return destination === "Programs" ? "#programs" : "#admissions";
}

export type ProgramCourse = {
  id: string;
  degree: string;
  title: string;
  description: string;
};

export const CORE_PROGRAM_TITLES = ["Computer Science", "Psychology", "Business"] as const;
export const MAX_EXTRA_PROGRAMS = 9;
export const PROGRAM_TITLE_LIMIT = 80;
export const PROGRAM_DEGREE_LIMIT = 80;
export const PROGRAM_DESCRIPTION_LIMIT = 240;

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
  extraPrograms: ProgramCourse[];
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
export type HomepageScalarKey = Exclude<HomepageContentKey, "extraPrograms">;

export type HomepageSectionId =
  | "welcome"
  | "classroom"
  | "programs"
  | "campus"
  | "portfolio"
  | "admissions"
  | "faq";

export type HomepageFieldMeta = {
  key: HomepageScalarKey;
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
  extraPrograms: [],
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
const SCALAR_KEYS = ALL_KEYS.filter((key): key is HomepageScalarKey => key !== "extraPrograms");
const PROGRAM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function hasDisallowedControlChars(text: string, allowNewlines: boolean) {
  return Array.from(text).some(character => {
    const code = character.charCodeAt(0);
    if (allowNewlines && (code === 10 || code === 13)) return false;
    return code < 32 || code === 127;
  });
}

function normalizeExtraPrograms(raw: unknown): ProgramCourse[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>(["admissions", ...CORE_PROGRAM_TITLES.map(title => title.toLowerCase())]);
  const courses: ProgramCourse[] = [];
  for (let index = 0; index < raw.length && courses.length < MAX_EXTRA_PROGRAMS; index += 1) {
    const entry = raw[index];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const rawId = typeof record.id === "string" && PROGRAM_ID_PATTERN.test(record.id.trim())
      ? record.id.trim()
      : `course-${index + 1}`;
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const degree = typeof record.degree === "string" ? record.degree.trim() : "";
    const description = typeof record.description === "string" ? record.description.trim() : "";
    if (!title || !degree || !description) continue;
    if (seenIds.has(rawId) || seenTitles.has(title.toLowerCase())) continue;
    seenIds.add(rawId);
    seenTitles.add(title.toLowerCase());
    courses.push({ id: rawId, degree, title, description });
  }
  return courses;
}

export function allHomepageProgramTitles(content: HomepageContent): string[] {
  return [...CORE_PROGRAM_TITLES, ...content.extraPrograms.map(course => course.title)];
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
  const result: HomepageContent = { ...DEFAULT_HOMEPAGE_CONTENT, extraPrograms: [] };
  if (rawContent && typeof rawContent === "object" && !Array.isArray(rawContent)) {
    const source = rawContent as Record<string, unknown>;
    for (const key of SCALAR_KEYS) {
      const value = source[key];
      if (key === "welcomeButtonDestination" || key === "admissionsButtonDestination") {
        if (isHomepageDestination(value)) result[key] = value;
      } else if (typeof value === "string" && value.trim()) {
        result[key] = value;
      }
    }
    result.extraPrograms = normalizeExtraPrograms(source.extraPrograms);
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

  const rawExtra = input.extraPrograms;
  const cleanedExtra: ProgramCourse[] = [];
  if (rawExtra !== undefined) {
    if (!Array.isArray(rawExtra)) {
      return { valid: false, message: "Programs: Additional program courses must be a list.", field: "extraPrograms", section: "programs" };
    }
    if (rawExtra.length > MAX_EXTRA_PROGRAMS) {
      return {
        valid: false,
        message: `Programs: You can add up to ${MAX_EXTRA_PROGRAMS} additional program courses.`,
        field: "extraPrograms",
        section: "programs",
      };
    }
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>(["admissions", ...CORE_PROGRAM_TITLES.map(title => title.toLowerCase())]);
    for (let index = 0; index < rawExtra.length; index += 1) {
      const entry = rawExtra[index];
      const labelPrefix = `Programs (Course ${index + 1})`;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return { valid: false, message: `${labelPrefix}: Course details are invalid.`, field: "extraPrograms", section: "programs" };
      }
      const record = entry as Record<string, unknown>;
      if (Object.keys(record).some(key => !["id", "degree", "title", "description"].includes(key))) {
        return { valid: false, message: `${labelPrefix}: Course contains unrecognized fields.`, field: "extraPrograms", section: "programs" };
      }
      const id = typeof record.id === "string" ? record.id.trim() : "";
      if (!PROGRAM_ID_PATTERN.test(id) || seenIds.has(id)) {
        return { valid: false, message: `${labelPrefix}: Course identifier is invalid or duplicated.`, field: "extraPrograms", section: "programs" };
      }
      seenIds.add(id);

      if (typeof record.title !== "string" || !record.title.trim()) {
        return { valid: false, message: `${labelPrefix}: Program title is required.`, field: "extraPrograms", section: "programs" };
      }
      const title = record.title.trim();
      if (Array.from(title).length > PROGRAM_TITLE_LIMIT) {
        return {
          valid: false,
          message: `${labelPrefix}: Program title must be ${PROGRAM_TITLE_LIMIT} characters or fewer.`,
          field: "extraPrograms",
          section: "programs",
        };
      }
      if (hasDisallowedControlChars(title, false)) {
        return { valid: false, message: `${labelPrefix}: Program title must be a single line of text.`, field: "extraPrograms", section: "programs" };
      }
      if (seenTitles.has(title.toLowerCase())) {
        return {
          valid: false,
          message: `${labelPrefix}: "${title}" is already listed as a program or reserved topic.`,
          field: "extraPrograms",
          section: "programs",
        };
      }
      seenTitles.add(title.toLowerCase());

      if (typeof record.degree !== "string" || !record.degree.trim()) {
        return { valid: false, message: `${labelPrefix}: Degree & focus label is required.`, field: "extraPrograms", section: "programs" };
      }
      const degree = record.degree.trim();
      if (Array.from(degree).length > PROGRAM_DEGREE_LIMIT) {
        return {
          valid: false,
          message: `${labelPrefix}: Degree & focus label must be ${PROGRAM_DEGREE_LIMIT} characters or fewer.`,
          field: "extraPrograms",
          section: "programs",
        };
      }
      if (hasDisallowedControlChars(degree, false)) {
        return { valid: false, message: `${labelPrefix}: Degree & focus label must be a single line of text.`, field: "extraPrograms", section: "programs" };
      }

      if (typeof record.description !== "string" || !record.description.trim()) {
        return { valid: false, message: `${labelPrefix}: Program description is required.`, field: "extraPrograms", section: "programs" };
      }
      const description = record.description.trim();
      if (Array.from(description).length > PROGRAM_DESCRIPTION_LIMIT) {
        return {
          valid: false,
          message: `${labelPrefix}: Program description must be ${PROGRAM_DESCRIPTION_LIMIT} characters or fewer.`,
          field: "extraPrograms",
          section: "programs",
        };
      }
      if (hasDisallowedControlChars(description, true)) {
        return { valid: false, message: `${labelPrefix}: Program description contains invalid characters.`, field: "extraPrograms", section: "programs" };
      }

      cleanedExtra.push({ id, degree, title, description });
    }
  }
  cleaned.extraPrograms = cleanedExtra;

  return { valid: true, content: cleaned as HomepageContent };
}

export type HomepageFieldDiff = {
  sectionId: HomepageSectionId;
  sectionTitle: string;
  key: string;
  label: string;
  before: string;
  after: string;
};

function formatProgramSummary(course: ProgramCourse) {
  return `${course.title} (${course.degree})\n${course.description}`;
}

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

  const basePrograms = baseline?.extraPrograms ?? [];
  const baseById = new Map(basePrograms.map(course => [course.id, course]));
  const seenIds = new Set<string>();

  for (const course of proposed.extraPrograms) {
    seenIds.add(course.id);
    const previous = baseById.get(course.id);
    const afterText = formatProgramSummary(course);
    if (!previous) {
      diffs.push({
        sectionId: "programs",
        sectionTitle: "Programs",
        key: `extraProgram:${course.id}`,
        label: `Added program course: ${course.title || "Untitled course"}`,
        before: "Not listed",
        after: afterText,
      });
    } else {
      const beforeText = formatProgramSummary(previous);
      if (beforeText !== afterText) {
        diffs.push({
          sectionId: "programs",
          sectionTitle: "Programs",
          key: `extraProgram:${course.id}`,
          label: `Program course: ${course.title || previous.title}`,
          before: beforeText,
          after: afterText,
        });
      }
    }
  }

  for (const previous of basePrograms) {
    if (seenIds.has(previous.id)) continue;
    diffs.push({
      sectionId: "programs",
      sectionTitle: "Programs",
      key: `extraProgram:${previous.id}`,
      label: `Removed program course: ${previous.title}`,
      before: formatProgramSummary(previous),
      after: "Removed",
    });
  }

  return diffs;
}

export function findFieldSection(key: HomepageContentKey | string): HomepageSectionId {
  if (key === "extraPrograms" || key.startsWith("extraProgram:")) return "programs";
  for (const section of HOMEPAGE_SECTIONS) {
    if (section.fields.some(field => field.key === key)) return section.id;
  }
  return "welcome";
}
