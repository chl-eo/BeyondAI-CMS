import sanitizeHtml from "sanitize-html";

export const ANNOUNCEMENT_FULL_CONTENT_HTML_LIMIT = 40_000;
export const ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT = 8_000;

const MEDIA_SRC_PATTERN = /^\/api\/(?:staff\/media|media\/public)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const MEDIA_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIA_FIND_PATTERN = /\/api\/(?:staff\/media|media\/public)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

function cleanAltText(value: string | undefined) {
  if (!value) return "Announcement image";
  const cleaned = Array.from(value.trim())
    .filter(character => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .slice(0, 240);
  return cleaned || "Announcement image";
}

export function extractAnnouncementMediaIds(html: string): string[] {
  if (!html) return [];
  const ids = new Set<string>();
  for (const match of html.matchAll(MEDIA_FIND_PATTERN)) {
    if (match[1]) ids.add(match[1].toLowerCase());
  }
  return Array.from(ids);
}

export function announcementPlainText(html: string): string {
  if (!html) return "";
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeAnnouncementHtml(raw: string): string {
  if (!raw || !raw.trim()) return "";
  const cleaned = sanitizeHtml(raw, {
    allowedTags: [
      "p",
      "br",
      "h2",
      "h3",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "ul",
      "ol",
      "li",
      "blockquote",
      "hr",
      "img",
    ],
    allowedAttributes: {
      p: ["style"],
      h2: ["style"],
      h3: ["style"],
      blockquote: ["style"],
      img: ["src", "alt", "data-media-id"],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(?:left|center|right|justify)$/],
      },
    },
    allowedSchemes: [],
    allowProtocolRelative: false,
    transformTags: {
      img: (_tagName, attribs): sanitizeHtml.Tag => {
        const srcMatch = attribs.src ? MEDIA_SRC_PATTERN.exec(attribs.src.trim()) : null;
        const attrId = attribs["data-media-id"] && MEDIA_UUID_PATTERN.test(attribs["data-media-id"].trim())
          ? attribs["data-media-id"].trim().toLowerCase()
          : null;
        const mediaId = srcMatch?.[1]?.toLowerCase() ?? attrId;
        if (!mediaId) {
          return { tagName: "img", attribs: {} };
        }
        return {
          tagName: "img",
          attribs: {
            src: `/api/media/public/${mediaId}`,
            alt: cleanAltText(attribs.alt),
            "data-media-id": mediaId,
          },
        };
      },
    },
    exclusiveFilter: frame => frame.tag === "img" && !frame.attribs["data-media-id"],
  }).trim();

  const text = announcementPlainText(cleaned);
  const mediaIds = extractAnnouncementMediaIds(cleaned);
  if (!text && mediaIds.length === 0) return "";
  return cleaned;
}

export function hasAnnouncementFullContent(html: string): boolean {
  if (!html || !html.trim()) return false;
  return announcementPlainText(html).length > 0 || extractAnnouncementMediaIds(html).length > 0;
}

export function toStaffAnnouncementHtml(html: string): string {
  if (!html) return "";
  return html.replace(
    /\/api\/media\/public\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi,
    "/api/staff/media/$1",
  );
}

export function toPublicAnnouncementHtml(html: string): string {
  if (!html) return "";
  return html.replace(
    /\/api\/staff\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi,
    "/api/media/public/$1",
  );
}
