"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  diffHomepageContent,
  findFieldSection,
  HOMEPAGE_DESTINATIONS,
  HOMEPAGE_SECTIONS,
  normalizeHomepageContent,
  validateHomepageContent,
  type HomepageContent,
  type HomepageContentKey,
  type HomepageSectionId,
} from "@/features/homepage/content";
import type { HeadlineDraft } from "@/features/homepage/draft";
import { previewPath } from "@/features/homepage/revision";
import { isAllowedPhotoMimeType, PHOTO_MAX_BYTES, staffMediaPath } from "@/features/media/photo";

type SaveResponse = {
  draft?: HeadlineDraft | null;
  message?: string;
  field?: HomepageContentKey;
  section?: HomepageSectionId;
};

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
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [fieldError, setFieldError] = useState<{ field: HomepageContentKey; message: string } | null>(null);
  const [conflict, setConflict] = useState<{ draft: HeadlineDraft | null } | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const fieldRefs = useRef<Partial<Record<HomepageContentKey, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>>({});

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
    if (section === activeSection) {
      fieldRefs.current[field]?.focus();
      return;
    }
    setActiveSection(section);
    queueMicrotask(() => {
      fieldRefs.current[field]?.focus();
    });
  }

  function updateField(key: HomepageContentKey, value: string) {
    setContent(prev => ({ ...prev, [key]: value }) as HomepageContent);
    if (fieldError?.field === key) setFieldError(null);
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
    setPending(true);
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
      setPending(false);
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
    <form onSubmit={save} noValidate className="mt-8 border border-neutral-400 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4 text-sm">
        <div>
          <p role="status" aria-live="polite" className="font-medium">
            {pending ? "Saving draft…" : dirty ? "Unsaved changes" : "Draft saved"}
          </p>
          {saved.restoredFromNumber && (
            <p className="mt-1 text-neutral-600">Restored from Revision {saved.restoredFromNumber}</p>
          )}
        </div>
        <div className="text-neutral-600">
          <p className="font-medium">Revision {saved.number} · Version {saved.version}</p>
          <p className="mt-1">
            Saved <time dateTime={saved.updatedAt}>{new Date(saved.updatedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })} SGT</time>
          </p>
        </div>
      </div>

      {conflict && (
        <section aria-label="Draft conflict" className="mt-5 border border-neutral-400 bg-neutral-100 p-4">
          <h2 className="font-semibold">{conflict.draft ? "Draft changed in another tab" : "This revision is no longer editable"}</h2>
          <p role="alert" className="mt-2 text-sm">
            Your text is still in the form. {conflict.draft ? "Compare the changes before choosing what to keep." : "Copy your text before reopening the homepage editor."}
          </p>
          {conflict.draft && (
            <>
              <div className="mt-4 space-y-3">
                {(conflictDiffs.length > 0 ? conflictDiffs : [{
                  sectionId: "welcome" as const,
                  sectionTitle: "Welcome",
                  key: "headline" as const,
                  label: "Headline",
                  before: conflict.draft.headline,
                  after: content.headline,
                }]).map(diff => (
                  <div key={diff.key} className="grid gap-4 border border-neutral-300 bg-white p-3 sm:grid-cols-2">
                    <div>
                      <h3 className="text-xs font-semibold text-neutral-600">Latest saved · {diff.label}</h3>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm">{diff.before}</p>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-neutral-600">Your edit · {diff.label}</h3>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm">{diff.after}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={() => resolveConflict(true)} className="border border-neutral-500 bg-white px-4 py-3 text-sm font-medium">Keep my edit</button>
                <button type="button" onClick={() => resolveConflict(false)} className="border border-neutral-500 bg-white px-4 py-3 text-sm font-medium">Use saved draft</button>
              </div>
            </>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <div className="lg:hidden">
          <label htmlFor="section-picker" className="block text-sm font-semibold">Section</label>
          <select
            id="section-picker"
            name="section"
            value={activeSection}
            onChange={event => setActiveSection(event.target.value as HomepageSectionId)}
            className="mt-2 w-full border border-neutral-400 bg-white px-3 py-3 text-sm font-medium"
          >
            {HOMEPAGE_SECTIONS.map(section => (
              <option key={section.id} value={section.id}>
                {section.title}{dirtySections.has(section.id) ? " (edited)" : ""}
              </option>
            ))}
          </select>
        </div>

        <nav aria-label="Homepage sections" className="hidden space-y-1 border-r border-neutral-200 pr-4 lg:block">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-600">Sections</p>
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
                className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium ${selected ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}
              >
                <span>{section.title}</span>
                {hasError ? <span aria-label="Has validation error">!</span> : hasEdits ? <span aria-label="Has unsaved edits">•</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5">
          <h2 className="text-xl font-semibold">{currentSection.title}</h2>
          {(currentSection.id === "welcome" || currentSection.id === "campus") && (() => {
            const isWelcome = currentSection.id === "welcome";
            const slotAssetId = isWelcome ? welcomePhotoAssetId : photoAssetId;
            const slotAlt = isWelcome ? content.welcomePhotoAlt : content.campusPhotoAlt;
            const slotError = isWelcome ? welcomePhotoError : photoError;
            const inputId = isWelcome ? "welcome-photo-upload" : "campus-photo-upload";
            const slotTitle = isWelcome ? "Welcome photo" : "Campus life photo";
            return (
              <div className="space-y-3 border border-neutral-300 bg-neutral-50 p-4">
                <p className="text-sm font-semibold">{slotTitle}</p>
                {slotAssetId ? (
                  <div className="max-w-md space-y-2">
                    <div className="aspect-[16/9] overflow-hidden border border-neutral-300 bg-neutral-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={staffMediaPath(slotAssetId)} alt={slotAlt || `Uploaded ${slotTitle.toLowerCase()} preview`} className="h-full w-full object-cover" />
                    </div>
                    <p className="text-xs text-neutral-600">16:9 crop preview · Private until published</p>
                  </div>
                ) : (
                  <p className="text-sm text-neutral-600">Using the default grayscale placeholder for {slotTitle.toLowerCase()}.</p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <label htmlFor={inputId} className="cursor-pointer border border-neutral-500 bg-white px-4 py-2 text-sm font-semibold">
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
                      className="border border-neutral-400 bg-white px-3 py-2 text-sm font-medium"
                    >
                      Use placeholder
                    </button>
                  )}
                </div>
                <p className="text-xs text-neutral-600">JPEG, PNG or WebP · Up to 5 MB and 16 megapixels. Metadata is stripped on upload.</p>
                {slotError && <p role="alert" className="text-sm font-semibold">{slotError}</p>}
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
            const describedBy = [
              field.help ? helpId : "",
              field.maxLength ? countId : "",
              error ? errorId : "",
            ].filter(Boolean).join(" ") || undefined;

            return (
              <div key={field.key}>
                <label htmlFor={inputId} className="block text-sm font-medium">{field.label}</label>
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
                    className="mt-2 w-full border border-neutral-400 bg-white px-3 py-3 text-base disabled:bg-neutral-100"
                  >
                    {HOMEPAGE_DESTINATIONS.map(destination => (
                      <option key={destination} value={destination}>{destination}</option>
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
                    className="mt-2 w-full min-w-0 border border-neutral-400 px-3 py-3 text-base disabled:bg-neutral-100"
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
                    className="mt-2 w-full min-w-0 border border-neutral-400 px-3 py-3 text-base disabled:bg-neutral-100"
                  />
                )}
                {(field.help || field.maxLength) && (
                  <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-neutral-600">
                    {field.help ? <p id={helpId}>{field.help}</p> : <span />}
                    {field.maxLength && (
                      <p id={countId}>{Array.from(value.trim()).length} / {field.maxLength} characters</p>
                    )}
                  </div>
                )}
                {error && <p id={errorId} role="alert" className="mt-2 text-sm font-semibold">{error}</p>}
              </div>
            );
          })}
        </div>
      </div>

      {message && <p role="status" aria-live="polite" className="mt-5 text-sm font-medium">{message}</p>}
      {needsSignIn && (
        <a href="/staff/sign-in" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline">
          Sign in in a new tab
        </a>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
        <p className="text-sm text-neutral-600">Saving saves all sections together and keeps the public page unchanged.</p>
        <div className="flex w-full gap-3 sm:w-auto">
          <button
            type="submit"
            disabled={pending || photoUploading || !dirty || Boolean(conflict)}
            className="flex-1 bg-neutral-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:flex-none"
          >
            {pending ? "Saving…" : "Save draft"}
          </button>
          {dirty || pending || photoUploading || conflict ? (
            <button
              type="button"
              disabled
              aria-describedby="preview-help"
              className="flex-1 border border-neutral-400 px-5 py-3 text-sm font-semibold opacity-50 sm:flex-none"
            >
              Preview
            </button>
          ) : (
            <a
              href={previewPath(saved)}
              className="flex-1 border border-neutral-400 px-5 py-3 text-center text-sm font-semibold sm:flex-none"
            >
              Preview
            </a>
          )}
        </div>
      </div>
      {(dirty || pending || conflict) && (
        <p id="preview-help" className="mt-3 text-sm text-neutral-600">Save and resolve any conflicts before opening preview.</p>
      )}
    </form>
  );
}
