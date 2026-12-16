"use client";

import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import {
  ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT,
  announcementPlainText,
  toStaffAnnouncementHtml,
} from "@/features/announcements/rich-text";
import { isAllowedPhotoMimeType, PHOTO_MAX_BYTES } from "@/features/media/photo";

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={event => event.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-[7px] px-2 text-xs font-semibold transition disabled:opacity-40 ${
        active
          ? "bg-[#1E3A5F] text-white"
          : "text-[#4B5565] hover:bg-[#E4E7EC]/70 hover:text-[#162032]"
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-[#E4E7EC]" />;
}

export function AnnouncementRichEditor({
  id = "notice-full-content",
  value,
  disabled = false,
  onChange,
}: {
  id?: string;
  value: string;
  disabled?: boolean;
  onChange: (html: string) => void;
}) {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef<string>(toStaffAnnouncementHtml(value));

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: false,
        strike: false,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      Placeholder.configure({
        placeholder: "Write the full announcement details shown when visitors click Read notice…",
      }),
    ],
    content: toStaffAnnouncementHtml(value),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Full information",
        class: "ms-notice-content min-h-[220px] px-4 py-3.5 text-sm text-[#162032] outline-none",
      },
    },
    onUpdate: ({ editor: current }) => {
      const html = current.getHTML();
      lastEmittedRef.current = html;
      onChange(html);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    const normalized = toStaffAnnouncementHtml(value);
    if (normalized !== lastEmittedRef.current) {
      lastEmittedRef.current = normalized;
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [editor, value]);

  async function handleImageFile(file: File) {
    if (!editor || uploadingImage || disabled) return;
    setUploadError("");
    if (!isAllowedPhotoMimeType(file.type)) {
      setUploadError("Select a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size <= 0 || file.size > PHOTO_MAX_BYTES) {
      setUploadError("Choose an image of 5 MB or smaller.");
      return;
    }

    setUploadingImage(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/staff/announcements/media", {
        method: "POST",
        body: form,
      });
      const result: { asset?: { id: string; url: string }; message?: string } = await response.json();
      if (!response.ok || !result.asset?.id || !result.asset?.url) {
        setUploadError(result.message || "Could not upload the selected image.");
        return;
      }
      const altFromFilename = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Announcement image";
      editor
        .chain()
        .focus()
        .setImage({ src: result.asset.url, alt: altFromFilename })
        .run();
    } catch {
      setUploadError("Could not upload the selected image. Please try again.");
    } finally {
      setUploadingImage(false);
    }
  }

  const plainCount = Array.from(announcementPlainText(value)).length;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-[#162032]">
          Full information
        </label>
        <p className="text-xs text-[#697586]">
          {plainCount.toLocaleString()} / {ANNOUNCEMENT_FULL_CONTENT_TEXT_LIMIT.toLocaleString()} text characters
        </p>
      </div>
      <p className="mt-0.5 text-xs text-[#697586]">
        Displayed on the full notice page when visitors click &ldquo;Read notice&rdquo;. Supports headings, lists, alignment, and images.
      </p>

      <div className="mt-2 overflow-hidden rounded-[12px] border border-[#CBD2DC] bg-white focus-within:border-[#1E3A5F] focus-within:ring-2 focus-within:ring-[#1E3A5F]/15">
        <div
          role="toolbar"
          aria-label="Full information formatting"
          className="flex flex-wrap items-center gap-1 border-b border-[#E4E7EC] bg-[#F7F8FA] px-2.5 py-2"
        >
          <ToolbarButton
            label="Paragraph"
            active={Boolean(editor?.isActive("paragraph") && !editor?.isActive("heading"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().setParagraph().run()}
          >
            P
          </ToolbarButton>
          <ToolbarButton
            label="Heading 2"
            active={Boolean(editor?.isActive("heading", { level: 2 }))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            H2
          </ToolbarButton>
          <ToolbarButton
            label="Heading 3"
            active={Boolean(editor?.isActive("heading", { level: 3 }))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            H3
          </ToolbarButton>

          <ToolbarDivider />

          <ToolbarButton
            label="Bold"
            active={Boolean(editor?.isActive("bold"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <span className="font-bold">B</span>
          </ToolbarButton>
          <ToolbarButton
            label="Italic"
            active={Boolean(editor?.isActive("italic"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <span className="italic">I</span>
          </ToolbarButton>
          <ToolbarButton
            label="Underline"
            active={Boolean(editor?.isActive("underline"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <span className="underline">U</span>
          </ToolbarButton>

          <ToolbarDivider />

          <ToolbarButton
            label="Align left"
            active={Boolean(editor?.isActive({ textAlign: "left" }))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          >
            Left
          </ToolbarButton>
          <ToolbarButton
            label="Align center"
            active={Boolean(editor?.isActive({ textAlign: "center" }))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          >
            Center
          </ToolbarButton>
          <ToolbarButton
            label="Align right"
            active={Boolean(editor?.isActive({ textAlign: "right" }))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          >
            Right
          </ToolbarButton>

          <ToolbarDivider />

          <ToolbarButton
            label="Bullet list"
            active={Boolean(editor?.isActive("bulletList"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            • List
          </ToolbarButton>
          <ToolbarButton
            label="Numbered list"
            active={Boolean(editor?.isActive("orderedList"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            1. List
          </ToolbarButton>
          <ToolbarButton
            label="Blockquote"
            active={Boolean(editor?.isActive("blockquote"))}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            Quote
          </ToolbarButton>

          <ToolbarDivider />

          <button
            type="button"
            disabled={disabled || uploadingImage || !editor}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[#CBD2DC] bg-white px-2.5 text-xs font-semibold text-[#162032] transition hover:bg-[#F1F3F6] disabled:opacity-45"
          >
            {uploadingImage ? "Uploading…" : "+ Image"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled || uploadingImage}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void handleImageFile(file);
            }}
            className="sr-only"
          />

          <ToolbarDivider />

          <ToolbarButton
            label="Undo"
            disabled={disabled || !editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            Undo
          </ToolbarButton>
          <ToolbarButton
            label="Redo"
            disabled={disabled || !editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            Redo
          </ToolbarButton>
        </div>

        <EditorContent editor={editor} />
      </div>

      <p className="mt-1.5 text-xs text-[#697586]">
        Images accept JPEG, PNG or WebP up to 5 MB and stay private until the announcement is published.
      </p>
      {uploadError && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-[#863846]">
          {uploadError}
        </p>
      )}
    </div>
  );
}
