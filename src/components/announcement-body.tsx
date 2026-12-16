import {
  sanitizeAnnouncementHtml,
  toPublicAnnouncementHtml,
  toStaffAnnouncementHtml,
} from "@/features/announcements/rich-text";

export function AnnouncementBody({
  html,
  mode,
  className = "",
}: {
  html: string;
  mode: "staff" | "public";
  className?: string;
}) {
  const sanitized = sanitizeAnnouncementHtml(html);
  if (!sanitized) return null;
  const resolved = mode === "staff" ? toStaffAnnouncementHtml(sanitized) : toPublicAnnouncementHtml(sanitized);

  return (
    <div
      className={`ms-notice-content ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: resolved }}
    />
  );
}
