"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  diffHomepageContent,
  findFieldSection,
  HOMEPAGE_DESTINATIONS,
  HOMEPAGE_SECTIONS,
  MAX_EXTRA_PROGRAMS,
  normalizeHomepageContent,
  PROGRAM_DEGREE_LIMIT,
  PROGRAM_DESCRIPTION_LIMIT,
  PROGRAM_TITLE_LIMIT,
  validateHomepageContent,
  type HomepageContent,
  type HomepageContentKey,
  type HomepageScalarKey,
  type HomepageSectionId,
  type ProgramCourse,
} from "@/features/homepage/content";
import type { HeadlineDraft } from "@/features/homepage/draft";
import { previewPath } from "@/features/homepage/revision";
import { isAllowedPhotoMimeType, PHOTO_MAX_BYTES, staffMediaPath } from "@/features/media/photo";
import { StatusPill } from "./status-pill";

type SaveResponse = {
  draft?: HeadlineDraft | null;
  message?: string;
  field?: HomepageContentKey;
  section?: HomepageSectionId;
};

const CORE_PROGRAM_META: Record<"programCs" | "programPsych" | "programBusiness", { index: number; title: string; degree: string }> = {
  programCs: { index: 1, title: "Computer Science", degree: "B.S. · Systems & logic" },
  programPsych: { index: 2, title: "Psychology", degree: "B.A. · Cognition & research" },
  programBusiness: { index: 3, title: "Business", degree: "B.S. · Strategy & ethics" },
};

function newProgramCourseId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `course-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `course-${Date.now().toString(36)}`;
}

function draftContent(draft: HeadlineDraft): HomepageContent {
  return normalizeHomepageContent(draft.headline, draft.content);
}

export function HeadlineEditor({ initialDraft }: { initialDraft: HeadlineDraft }) {
  const normalizedInitial: HeadlineDraft = {
    ...initialDraft,
    content: draftContent(initialDraft),
    welcomePhotoAssetId: initialDraft.welcomePhotoAssetId ?? null,
    photoAssetId: initialDraft.photoAssetId ?? null,
  };
  const [saved, setSaved] = useState<HeadlineDraft>(normalizedInitial);
  const [content, setContent] = useState<HomepageContent>(normalizedInitial.content);
  const [welcomePhotoAssetId, setWelcomePhotoAssetId] = useState<string | null>(normalizedInitial.welcomePhotoAssetId ?? null);
  const [photoAssetId, setPhotoAssetId] = useState<string | null>(normalizedInitial.photoAssetId ?? null);
  const [photoUploadingSlot, setPhotoUploadingSlot] = useState<"welcome" | "campus" | null>(null);
  const [welcomePhotoError, setWelcomePhotoError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [activeSection, setActiveSection] = useState<HomepageSectionId>("welcome");
  const [savingTarget, setSavingTarget] = useState<string | null>(null);
  const pending = savingTarget !== null;
  const [message, setMessage] = useState("");
  const [fieldError, setFieldError] = useState<{ field: HomepageContentKey; message: string } | null>(null);
  const [conflict, setConflict] = useState<{ draft: HeadlineDraft | null } | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const fieldRefs = useRef<Partial<Record<HomepageScalarKey, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>>({});
  const extraProgramsSectionRef = useRef<HTMLDivElement>(null);

  const dirtyFields = diffHomepageContent(content, saved.content);
  const welcomePhotoDirty = welcomePhotoAssetId !== (saved.welcomePhotoAssetId ?? null);
  const photoDirty = photoAssetId !== (saved.photoAssetId ?? null);
  const photoUploading = photoUploadingSlot !== null;
  const dirty = dirtyFields.length > 0 || welcomePhotoDirty || photoDirty;
  const dirtySections = new Set(dirtyFields.map(diff => diff.sectionId));
  if (welcomePhotoDirty) dirtySections.add("welcome");
  if (photoDirty) dirtySections.add("campus");
  const currentSection = HOMEPAGE_SECTIONS.find(section => section.id === activeSection) ?? HOMEPAGE_SECTIONS[0];

  useEffect(() => {
    if (!dirty) return;
    const warnOnReload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const warnOnLink = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download") || (link.hash && link.pathname === location.pathname)) return;
      if (!window.confirm("Leave this page and discard your unsaved homepage edits?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warnOnReload);
    document.addEventListener("click", warnOnLink, true);
    return () => {
      window.removeEventListener("beforeunload", warnOnReload);
      document.removeEventListener("click", warnOnLink, true);
    };
  }, [dirty]);

  function focusField(field: HomepageContentKey) {
    const section = findFieldSection(field);
    const focusTarget = () => {
      if (field === "extraPrograms") {
        extraProgramsSectionRef.current?.querySelector<HTMLElement>("input, textarea, button")?.focus();
        return;
      }
      fieldRefs.current[field]?.focus();
    };
    if (section === activeSection) {
      focusTarget();
      return;
    }
    setActiveSection(section);
    queueMicrotask(focusTarget);
  }

  function updateField(key: HomepageScalarKey, value: string) {
    setContent(prev => ({ ...prev, [key]: value }) as HomepageContent);
    if (fieldError?.field === key) setFieldError(null);
    setMessage("");
  }

  function addProgramCourse() {
    if (content.extraPrograms.length >= MAX_EXTRA_PROGRAMS) return;
    const nextCourse: ProgramCourse = {
      id: newProgramCourseId(),
      degree: "",
      title: "",
      description: "",
    };
    setContent(prev => ({
      ...prev,
      extraPrograms: [...prev.extraPrograms, nextCourse],
    }));
    if (fieldError?.field === "extraPrograms") setFieldError(null);
    setMessage("");
  }

  function updateProgramCourse(id: string, key: "degree" | "title" | "description", value: string) {
    setContent(prev => ({
      ...prev,
      extraPrograms: prev.extraPrograms.map(course =>
        course.id === id ? { ...course, [key]: value } : course,
      ),
    }));
    if (fieldError?.field === "extraPrograms") setFieldError(null);
    setMessage("");
  }

  function removeProgramCourse(id: string) {
    setContent(prev => ({
      ...prev,
      extraPrograms: prev.extraPrograms.filter(course => course.id !== id),
    }));
    if (fieldError?.field === "extraPrograms") setFieldError(null);
    setMessage("");
  }

  async function uploadPhoto(slot: "welcome" | "campus", file: File) {
    const setSlotError = slot === "welcome" ? setWelcomePhotoError : setPhotoError;
    setSlotError("");
    if (!isAllowedPhotoMimeType(file.type)) {
      setSlotError("Select a JPEG, PNG or WebP photo.");
      return;
    }
    if (file.size <= 0 || file.size > PHOTO_MAX_BYTES) {
      setSlotError("Choose a photo of 5 MB or smaller.");
      return;
    }
    setPhotoUploadingSlot(slot);
    setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/staff/homepage/photo", { method: "POST", body: form });
      const result: { asset?: { id: string }; message?: string } = await response.json();
      if (!response.ok || !result.asset?.id) {
        setSlotError(result.message || "Could not upload the selected photo.");
        return;
      }
      if (slot === "welcome") {
        setWelcomePhotoAssetId(result.asset.id);
        setMessage("Welcome photo uploaded. Review its alternative text and save the draft to attach it.");
      } else {
        setPhotoAssetId(result.asset.id);
        setMessage("Campus life photo uploaded. Review its alternative text and save the draft to attach it.");
      }
    } catch {
      setSlotError("Could not upload the photo. Please try again.");
    } finally {
      setPhotoUploadingSlot(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photoUploading || conflict) return;
    const validation = validateHomepageContent(content);
    if (!validation.valid) {
      if (validation.field) {
        setFieldError({ field: validation.field, message: validation.message });
        focusField(validation.field);
      } else {
        setMessage(validation.message);
      }
      return;
    }
    setSavingTarget("all");
    setMessage("");
    setFieldError(null);
    setNeedsSignIn(false);
    try {
      const response = await fetch("/api/staff/homepage/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revisionId: saved.id,
          version: saved.version,
          headline: content.headline,
          content,
          ...(welcomePhotoDirty ? { welcomePhotoAssetId } : {}),
          ...(photoDirty ? { photoAssetId } : {}),
        }),
      });
      const result: SaveResponse = await response.json();
      if (response.status === 409) {
        const latest = result.draft ? { ...result.draft, content: draftContent(result.draft) } : null;
        setConflict({ draft: latest });
      } else if (response.status === 401) {
        setNeedsSignIn(true);
        setMessage("Your session has ended. Sign in again in a new tab, then retry this save. Your edits are still here.");
      } else if (response.status === 403) {
        setMessage("This account cannot save the homepage. Your edits are still here.");
      } else if (response.status === 400 && result.field) {
        setFieldError({ field: result.field, message: result.message || "Check the highlighted field and try again." });
        focusField(result.field);
      } else if (!response.ok || !result.draft) {
        setMessage("Could not save the draft. Your text is still here. Please try again.");
      } else {
        const nextSaved: HeadlineDraft = {
          ...result.draft,
          content: draftContent(result.draft),
          welcomePhotoAssetId: result.draft.welcomePhotoAssetId ?? null,
          photoAssetId: result.draft.photoAssetId ?? null,
        };
        setSaved(nextSaved);
        setContent(nextSaved.content);
        setWelcomePhotoAssetId(nextSaved.welcomePhotoAssetId ?? null);
        setPhotoAssetId(nextSaved.photoAssetId ?? null);
        setMessage("Draft saved. The live homepage is unchanged.");
      }
    } catch {
      setMessage("Could not save the draft. Your text is still here. Please try again.");
    } finally {
      setSavingTarget(null);
    }
  }

  async function saveSingleProgram(
    target:
      | { kind: "core"; key: "programCs" | "programPsych" | "programBusiness"; label: string }
      | { kind: "extra"; courseId: string },
  ) {
    if (pending || photoUploading || conflict) return;

    let candidateContent: HomepageContent;
    let targetId: string;
    let savedLabel: string;

    if (target.kind === "core") {
      candidateContent = {
        ...saved.content,
        [target.key]: content[target.key],
      };
      targetId = target.key;
      savedLabel = target.label;
    } else {
      const course = content.extraPrograms.find(item => item.id === target.courseId);
      if (!course) return;
      const existsInSaved = saved.content.extraPrograms.some(item => item.id === course.id);
      const nextExtra = existsInSaved
        ? saved.content.extraPrograms.map(item => (item.id === course.id ? course : item))
        : [...saved.content.extraPrograms, course];
      candidateContent = {
        ...saved.content,
        extraPrograms: nextExtra,
      };
      targetId = course.id;
      savedLabel = course.title.trim() || "Program course";
    }

    const validation = validateHomepageContent(candidateContent);
    if (!validation.valid) {
      if (validation.field) {
        setFieldError({ field: validation.field, message: validation.message });
        focusField(validation.field);
      } else {
        setMessage(validation.message);
      }
      return;
    }

    setSavingTarget(targetId);
    setMessage("");
    setFieldError(null);
    setNeedsSignIn(false);
    try {
      const response = await fetch("/api/staff/homepage/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revisionId: saved.id,
          version: saved.version,
          headline: candidateContent.headline,
          content: candidateContent,
        }),
      });
      const result: SaveResponse = await response.json();
      if (response.status === 409) {
        const latest = result.draft ? { ...result.draft, content: draftContent(result.draft) } : null;
        setConflict({ draft: latest });
      } else if (response.status === 401) {
        setNeedsSignIn(true);
        setMessage("Your session has ended. Sign in again in a new tab, then retry this save. Your edits are still here.");
      } else if (response.status === 403) {
        setMessage("This account cannot save the homepage. Your edits are still here.");
      } else if (response.status === 400 && result.field) {
        setFieldError({ field: result.field, message: result.message || "Check the highlighted field and try again." });
        focusField(result.field);
      } else if (!response.ok || !result.draft) {
        setMessage(`Could not save ${savedLabel}. Your text is still here. Please try again.`);
      } else {
        const nextSaved: HeadlineDraft = {
          ...result.draft,
          content: draftContent(result.draft),
          welcomePhotoAssetId: result.draft.welcomePhotoAssetId ?? null,
          photoAssetId: result.draft.photoAssetId ?? null,
        };
        setSaved(nextSaved);
        if (target.kind === "core") {
          setContent(prev => ({
            ...prev,
            [target.key]: nextSaved.content[target.key],
          }));
        } else {
          const savedCourse = nextSaved.content.extraPrograms.find(item => item.id === target.courseId);
          if (savedCourse) {
            setContent(prev => ({
              ...prev,
              extraPrograms: prev.extraPrograms.map(item => (item.id === target.courseId ? savedCourse : item)),
            }));
          }
        }
        setMessage(`Saved ${savedLabel} to draft. The live homepage is unchanged.`);
      }
    } catch {
      setMessage(`Could not save ${savedLabel}. Your text is still here. Please try again.`);
    } finally {
      setSavingTarget(null);
    }
  }

  function resolveConflict(keepMine: boolean) {
    if (!conflict?.draft) return;
    const latest: HeadlineDraft = {
      ...conflict.draft,
      content: draftContent(conflict.draft),
      welcomePhotoAssetId: conflict.draft.welcomePhotoAssetId ?? null,
      photoAssetId: conflict.draft.photoAssetId ?? null,
    };
    setSaved(latest);
    if (!keepMine) {
      setContent(latest.content);
      setWelcomePhotoAssetId(latest.welcomePhotoAssetId ?? null);
      setPhotoAssetId(latest.photoAssetId ?? null);
    }
    setConflict(null);
    setFieldError(null);
    setMessage(keepMine ? "Your edit is ready. Save draft to replace the latest saved draft." : "Loaded the latest saved draft.");
    focusField("headline");
  }

  const conflictDiffs = conflict?.draft ? diffHomepageContent(content, conflict.draft.content) : [];

  return (
    <form
      onSubmit={save}
      noValidate
      className="mt-6 rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] pb-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" aria-live="polite">
            <StatusPill
              label={pending ? "Saving draft…" : dirty ? "Unsaved changes" : "Draft saved"}
              tone={pending ? "review" : dirty ? "review" : "live"}
            />
          </p>
          {saved.restoredFromNumber && (
            <p className="text-xs font-medium text-[#697586]">
              Restored from Revision {saved.restoredFromNumber}
            </p>
          )}
        </div>
        <div className="text-xs text-[#697586] sm:text-right">
          <p className="font-semibold text-[#162032]">
            Revision {saved.number} · Version {saved.version}
          </p>
          <p className="mt-0.5">
            Saved{" "}
            <time dateTime={saved.updatedAt}>
              {new Date(saved.updatedAt).toLocaleString("en-SG", {
                timeZone: "Asia/Singapore",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              SGT
            </time>
          </p>
        </div>
      </div>

      {saved.revertNote && (
        <section
          aria-label="Reviewer revert note"
          className="mt-5 rounded-xl border border-[#863846]/30 bg-[#F7ECEE]/55 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#863846]">
              Sent back from History · Reverted by {saved.revertNote.actorName}
              {saved.restoredFromNumber ? ` to Revision ${saved.restoredFromNumber}` : ""}
            </p>
            <StatusPill label="Changes requested" tone="changes" />
          </div>
          <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm font-medium leading-relaxed text-[#162032]">
            {saved.revertNote.reason}
          </p>
        </section>
      )}

      {conflict && (
        <section
          aria-label="Draft conflict"
          className="mt-5 rounded-xl border border-[#863846]/35 bg-[#F7ECEE]/55 p-4"
        >
          <h2 className="font-display text-base font-semibold text-[#863846]">
            {conflict.draft ? "Draft changed in another tab" : "This revision is no longer editable"}
          </h2>
          <p role="alert" className="mt-1.5 text-sm text-[#162032]">
            Your text is still in the form.{" "}
            {conflict.draft
              ? "Compare the changes before choosing what to keep."
              : "Copy your text before reopening the homepage editor."}
          </p>
          {conflict.draft && (
            <>
              <div className="mt-4 space-y-3">
                {(conflictDiffs.length > 0
                  ? conflictDiffs
                  : [
                      {
                        sectionId: "welcome" as const,
                        sectionTitle: "Welcome",
                        key: "headline" as const,
                        label: "Headline",
                        before: conflict.draft.headline,
                        after: content.headline,
                      },
                    ]
                ).map(diff => (
                  <div
                    key={diff.key}
                    className="grid gap-4 rounded-[10px] border border-[#E4E7EC] bg-white p-3.5 sm:grid-cols-2"
                  >
                    <div>
                      <h3 className="text-xs font-semibold text-[#697586]">Latest saved · {diff.label}</h3>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm text-[#4B5565]">{diff.before}</p>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#1E3A5F]">Your edit · {diff.label}</h3>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm font-medium text-[#162032]">{diff.after}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => resolveConflict(true)}
                  className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#152B47]"
                >
                  Keep my edit
                </button>
                <button
                  type="button"
                  onClick={() => resolveConflict(false)}
                  className="rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
                >
                  Use saved draft
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[204px_minmax(0,1fr)]">
        <div className="lg:hidden">
          <label htmlFor="section-picker" className="block text-sm font-semibold text-[#162032]">
            Section
          </label>
          <select
            id="section-picker"
            name="section"
            value={activeSection}
            onChange={event => setActiveSection(event.target.value as HomepageSectionId)}
            className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#162032] outline-none focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
          >
            {HOMEPAGE_SECTIONS.map(section => (
              <option key={section.id} value={section.id}>
                {section.title}
                {dirtySections.has(section.id) ? " (edited)" : ""}
              </option>
            ))}
          </select>
        </div>

        <nav
          aria-label="Homepage sections"
          className="hidden space-y-1 border-r border-[#E4E7EC] pr-4 lg:block"
        >
          <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-[#697586]">
            Sections
          </p>
          {HOMEPAGE_SECTIONS.map(section => {
            const selected = section.id === activeSection;
            const hasEdits = dirtySections.has(section.id);
            const hasError = fieldError && findFieldSection(fieldError.field) === section.id;
            return (
              <button
                key={section.id}
                type="button"
                aria-current={selected ? "step" : undefined}
                onClick={() => setActiveSection(section.id)}
                className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm font-medium transition ${
                  selected
                    ? "bg-[#1E3A5F] text-white"
                    : "text-[#4B5565] hover:bg-[#F7F8FA] hover:text-[#162032]"
                }`}
              >
                <span>{section.title}</span>
                {hasError ? (
                  <span aria-label="Has validation error" className={selected ? "text-white" : "text-[#863846]"}>
                    !
                  </span>
                ) : hasEdits ? (
                  <span aria-label="Has unsaved edits" className={selected ? "text-white/80" : "text-[#B5893D]"}>
                    •
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5">
          <h2 className="font-display text-xl font-semibold text-[#162032]">{currentSection.title}</h2>

          {(currentSection.id === "welcome" || currentSection.id === "campus") && (() => {
            const isWelcome = currentSection.id === "welcome";
            const slotAssetId = isWelcome ? welcomePhotoAssetId : photoAssetId;
            const slotAlt = isWelcome ? content.welcomePhotoAlt : content.campusPhotoAlt;
            const slotError = isWelcome ? welcomePhotoError : photoError;
            const inputId = isWelcome ? "welcome-photo-upload" : "campus-photo-upload";
            const slotTitle = isWelcome ? "Welcome photo" : "Campus life photo";
            return (
              <div className="space-y-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#162032]">{slotTitle}</p>
                  <StatusPill
                    label={slotAssetId ? "Uploaded · Private" : "Default visual"}
                    tone={slotAssetId ? "approved" : "draft"}
                  />
                </div>
                {slotAssetId ? (
                  <div className="max-w-md space-y-2">
                    <div className="aspect-[16/9] overflow-hidden rounded-[10px] border border-[#E4E7EC] bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={staffMediaPath(slotAssetId)}
                        alt={slotAlt || `Uploaded ${slotTitle.toLowerCase()} preview`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="text-xs text-[#697586]">16:9 crop preview · Private until published</p>
                  </div>
                ) : (
                  <p className="text-sm text-[#4B5565]">
                    Using the default Mindspire visual for {slotTitle.toLowerCase()}.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor={inputId}
                    className="cursor-pointer rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2 text-sm font-semibold text-[#162032] transition hover:bg-[#F1F3F6]"
                  >
                    {photoUploadingSlot === (isWelcome ? "welcome" : "campus")
                      ? "Uploading photo…"
                      : slotAssetId
                        ? `Replace ${slotTitle.toLowerCase()}`
                        : `Upload ${slotTitle.toLowerCase()}`}
                  </label>
                  <input
                    id={inputId}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={pending || photoUploading}
                    onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void uploadPhoto(isWelcome ? "welcome" : "campus", file);
                    }}
                    className="sr-only"
                  />
                  {slotAssetId && (
                    <button
                      type="button"
                      disabled={pending || photoUploading}
                      onClick={() => {
                        if (isWelcome) {
                          setWelcomePhotoAssetId(null);
                          setWelcomePhotoError("");
                        } else {
                          setPhotoAssetId(null);
                          setPhotoError("");
                        }
                      }}
                      className="rounded-[10px] bg-[#F1F3F6] px-3.5 py-2 text-sm font-medium text-[#4B5565] transition hover:bg-[#E4E7EC] hover:text-[#162032]"
                    >
                      Use placeholder
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#697586]">
                  JPEG, PNG or WebP · Up to 5 MB and 16 megapixels. Metadata is stripped on upload.
                </p>
                {slotError && (
                  <p role="alert" className="text-sm font-semibold text-[#863846]">
                    {slotError}
                  </p>
                )}
              </div>
            );
          })()}

          {currentSection.fields.map(field => {
            const value = content[field.key];
            const error = fieldError?.field === field.key ? fieldError.message : "";
            const inputId = `field-${field.key}`;
            const helpId = `${inputId}-help`;
            const countId = `${inputId}-count`;
            const errorId = `${inputId}-error`;
            const describedBy =
              [field.help ? helpId : "", field.maxLength ? countId : "", error ? errorId : ""]
                .filter(Boolean)
                .join(" ") || undefined;
            const inputClasses = `mt-1.5 w-full min-w-0 rounded-[10px] border bg-white px-3.5 py-2.5 text-base text-[#162032] outline-none transition focus:ring-2 disabled:bg-[#F7F8FA] disabled:text-[#697586] ${
              error
                ? "border-[#863846] focus:border-[#863846] focus:ring-[#863846]/15"
                : "border-[#CBD2DC] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15"
            }`;

            if (field.key === "programCs" || field.key === "programPsych" || field.key === "programBusiness") {
              const coreKey = field.key;
              const meta = CORE_PROGRAM_META[coreKey];
              const cardDirty = content[coreKey] !== saved.content[coreKey];
              const cardSaving = savingTarget === coreKey;
              return (
                <div
                  key={field.key}
                  className="space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-[0_1px_4px_rgba(15,34,61,0.03)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                      Core program {meta.index}
                    </p>
                    <span className="rounded-full border border-[#E4E7EC] bg-[#F7F8FA] px-2.5 py-0.5 text-xs font-medium text-[#697586]">
                      Core degree
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-sm font-semibold text-[#162032]">Program title</p>
                      <div className="mt-1.5 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] px-3.5 py-2 text-sm font-medium text-[#162032]">
                        {meta.title}
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#162032]">Degree &amp; focus label</p>
                      <div className="mt-1.5 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] px-3.5 py-2 text-sm text-[#4B5565]">
                        {meta.degree}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor={inputId} className="block text-sm font-semibold text-[#162032]">
                        {meta.title} description
                      </label>
                      {field.maxLength && (
                        <p id={countId} className="text-xs font-medium text-[#697586]">
                          {Array.from(value.trim()).length} / {field.maxLength}
                        </p>
                      )}
                    </div>
                    <textarea
                      ref={element => { fieldRefs.current[field.key] = element; }}
                      id={inputId}
                      name={field.key}
                      rows={2}
                      value={value}
                      disabled={pending}
                      aria-invalid={Boolean(error)}
                      aria-describedby={describedBy}
                      onChange={event => updateField(field.key, event.target.value)}
                      className={`mt-1.5 w-full min-w-0 rounded-[10px] border bg-white px-3.5 py-2 text-sm text-[#162032] outline-none transition focus:ring-2 disabled:bg-[#F7F8FA] disabled:text-[#697586] ${
                        error
                          ? "border-[#863846] focus:border-[#863846] focus:ring-[#863846]/15"
                          : "border-[#CBD2DC] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15"
                      }`}
                    />
                    {error && (
                      <p id={errorId} role="alert" className="mt-1.5 text-sm font-medium text-[#863846]">
                        {error}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end border-t border-[#E4E7EC] pt-3">
                    <button
                      type="button"
                      disabled={pending || photoUploading || !cardDirty || Boolean(conflict)}
                      onClick={() => void saveSingleProgram({ kind: "core", key: coreKey, label: meta.title })}
                      className="rounded-[10px] bg-[#1E3A5F] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45"
                    >
                      {cardSaving ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div key={field.key}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <label htmlFor={inputId} className="block text-sm font-semibold text-[#162032]">
                    {field.label}
                  </label>
                  {field.maxLength && (
                    <p id={countId} className="text-xs font-medium text-[#697586]">
                      {Array.from(value.trim()).length} / {field.maxLength} characters
                    </p>
                  )}
                </div>

                {field.kind === "destination" ? (
                  <select
                    ref={element => { fieldRefs.current[field.key] = element; }}
                    id={inputId}
                    name={field.key}
                    value={value}
                    disabled={pending}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onChange={event => updateField(field.key, event.target.value)}
                    className={inputClasses}
                  >
                    {HOMEPAGE_DESTINATIONS.map(destination => (
                      <option key={destination} value={destination}>
                        {destination}
                      </option>
                    ))}
                  </select>
                ) : field.kind === "textarea" ? (
                  <textarea
                    ref={element => { fieldRefs.current[field.key] = element; }}
                    id={inputId}
                    name={field.key}
                    rows={3}
                    value={value}
                    disabled={pending}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onChange={event => updateField(field.key, event.target.value)}
                    className={inputClasses}
                  />
                ) : (
                  <input
                    ref={element => { fieldRefs.current[field.key] = element; }}
                    id={inputId}
                    name={field.key}
                    type="text"
                    value={value}
                    disabled={pending}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onChange={event => updateField(field.key, event.target.value)}
                    className={inputClasses}
                  />
                )}

                {field.help && (
                  <p id={helpId} className="mt-1.5 text-xs text-[#697586]">
                    {field.help}
                  </p>
                )}
                {error && (
                  <p id={errorId} role="alert" className="mt-1.5 text-sm font-medium text-[#863846]">
                    {error}
                  </p>
                )}
              </div>
            );
          })}

          {currentSection.id === "programs" && (
            <div
              ref={extraProgramsSectionRef}
              className="space-y-4 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#162032]">Additional program courses</h3>
                  <p className="mt-0.5 text-xs text-[#697586]">
                    Add extra degree courses to display on the homepage ({content.extraPrograms.length} / {MAX_EXTRA_PROGRAMS} added). Changes go through normal review before going live.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending || content.extraPrograms.length >= MAX_EXTRA_PROGRAMS}
                  onClick={addProgramCourse}
                  className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45"
                >
                  + Add program course
                </button>
              </div>

              {fieldError?.field === "extraPrograms" && (
                <p role="alert" className="rounded-[10px] border border-[#863846]/30 bg-[#F7ECEE]/60 px-3.5 py-2.5 text-sm font-medium text-[#863846]">
                  {fieldError.message}
                </p>
              )}

              {content.extraPrograms.length > 0 ? (
                <div className="space-y-4">
                  {content.extraPrograms.map((course, index) => {
                    const titleId = `extra-program-title-${course.id}`;
                    const degreeId = `extra-program-degree-${course.id}`;
                    const descId = `extra-program-desc-${course.id}`;
                    const savedCourse = saved.content.extraPrograms.find(item => item.id === course.id);
                    const courseDirty = !savedCourse
                      || savedCourse.title !== course.title
                      || savedCourse.degree !== course.degree
                      || savedCourse.description !== course.description;
                    const courseSaving = savingTarget === course.id;
                    return (
                      <div
                        key={course.id}
                        className="space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-[0_1px_4px_rgba(15,34,61,0.03)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-2.5">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                            Additional course {index + 1}
                          </p>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => removeProgramCourse(course.id)}
                            className="rounded-[8px] border border-[#CBD2DC] bg-white px-2.5 py-1 text-xs font-semibold text-[#863846] transition hover:bg-[#F7ECEE]/60 disabled:opacity-45"
                          >
                            Remove course
                          </button>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <div className="flex items-baseline justify-between gap-2">
                              <label htmlFor={titleId} className="block text-sm font-semibold text-[#162032]">
                                Program title
                              </label>
                              <span className="text-xs text-[#697586]">
                                {Array.from(course.title.trim()).length} / {PROGRAM_TITLE_LIMIT}
                              </span>
                            </div>
                            <input
                              id={titleId}
                              type="text"
                              value={course.title}
                              disabled={pending}
                              placeholder="e.g., Data Science"
                              onChange={event => updateProgramCourse(course.id, "title", event.target.value)}
                              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-sm text-[#162032] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
                            />
                          </div>

                          <div>
                            <div className="flex items-baseline justify-between gap-2">
                              <label htmlFor={degreeId} className="block text-sm font-semibold text-[#162032]">
                                Degree &amp; focus label
                              </label>
                              <span className="text-xs text-[#697586]">
                                {Array.from(course.degree.trim()).length} / {PROGRAM_DEGREE_LIMIT}
                              </span>
                            </div>
                            <input
                              id={degreeId}
                              type="text"
                              value={course.degree}
                              disabled={pending}
                              placeholder="e.g., B.S. · Statistical modeling"
                              onChange={event => updateProgramCourse(course.id, "degree", event.target.value)}
                              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-sm text-[#162032] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <label htmlFor={descId} className="block text-sm font-semibold text-[#162032]">
                              Course description
                            </label>
                            <span className="text-xs text-[#697586]">
                              {Array.from(course.description.trim()).length} / {PROGRAM_DESCRIPTION_LIMIT}
                            </span>
                          </div>
                          <textarea
                            id={descId}
                            rows={2}
                            value={course.description}
                            disabled={pending}
                            placeholder="Describe what students investigate and build in this degree."
                            onChange={event => updateProgramCourse(course.id, "description", event.target.value)}
                            className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-sm text-[#162032] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
                          />
                        </div>

                        <div className="flex justify-end border-t border-[#E4E7EC] pt-3">
                          <button
                            type="button"
                            disabled={pending || photoUploading || !courseDirty || Boolean(conflict)}
                            onClick={() => void saveSingleProgram({ kind: "extra", courseId: course.id })}
                            className="rounded-[10px] bg-[#1E3A5F] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45"
                          >
                            {courseSaving ? "Saving…" : "Save"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#697586]">
                  No additional courses yet. Click &ldquo;+ Add program course&rdquo; to propose a new degree on the homepage.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {message && (
        <p
          role="status"
          aria-live="polite"
          className="mt-5 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] px-4 py-3 text-sm font-medium text-[#162032]"
        >
          {message}
        </p>
      )}
      {needsSignIn && (
        <a
          href="/staff/sign-in"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block text-sm font-semibold text-[#1E3A5F] underline"
        >
          Sign in in a new tab
        </a>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E7EC] pt-5">
        <p className="text-xs text-[#697586]">
          Saving saves all sections together and keeps the public page unchanged.
        </p>
        <div className="flex w-full gap-2.5 sm:w-auto">
          <button
            type="submit"
            disabled={pending || photoUploading || !dirty || Boolean(conflict)}
            className="flex-1 rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45 sm:flex-none"
          >
            {savingTarget === "all" ? "Saving…" : "Save draft"}
          </button>
          {dirty || pending || photoUploading || conflict ? (
            <button
              type="button"
              disabled
              aria-describedby="preview-help"
              className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-5 py-2.5 text-sm font-semibold text-[#162032] opacity-45 sm:flex-none"
            >
              Preview
            </button>
          ) : (
            <a
              href={previewPath(saved)}
              className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-5 py-2.5 text-center text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] sm:flex-none"
            >
              Preview
            </a>
          )}
        </div>
      </div>
      {(dirty || pending || conflict) && (
        <p id="preview-help" className="mt-2.5 text-xs text-[#697586]">
          Save and resolve any conflicts before opening preview.
        </p>
      )}
    </form>
  );
}
