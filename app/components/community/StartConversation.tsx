"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeftIcon,
  BoldIcon,
  CheckIcon,
  EyeIcon,
  ItalicIcon,
  LinkIcon,
  ListBulletIcon,
  PhotoIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { COMMUNITY_CATEGORIES } from "@/lib/community-categories";
import { createConversation } from "@/lib/community-actions";
import type {
  CommunityCategory,
  IdentityEntryMode,
} from "@/lib/community-types";
import { supabase } from "@/lib/supabase/client";

const DRAFT_KEY = "loopin:new-conversation";

type Draft = {
  title: string;
  content: string;
  category: CommunityCategory | null;
  entryMode: IdentityEntryMode | null;
};

const emptyDraft: Draft = {
  title: "",
  content: "",
  category: null,
  entryMode: null,
};

export function StartConversation({
  userId,
  displayName,
}: {
  userId: string | null;
  displayName: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [hydrated, setHydrated] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Draft> & {
          isAnonymous?: boolean;
        };
        setDraft({
          ...emptyDraft,
          ...parsed,
          entryMode:
            parsed.entryMode ??
            (typeof parsed.isAnonymous === "boolean"
              ? parsed.isAnonymous
                ? "anonymous"
                : "public"
              : null),
        });
      }
    } catch {
      // A broken local draft should never block the composer.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const uploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    if (!userId) {
      setError("Sign in before attaching an image. Your written draft will stay here.");
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setError("Choose an image under 10 MB.");
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("uploads")
        .upload(path, file);
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("uploads").getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "The image could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (
      !draft.title.trim() ||
      !draft.content.trim() ||
      !draft.category ||
      !draft.entryMode
    ) {
      setError(
        "Add a title, some context, one category, and choose how you will appear.",
      );
      return;
    }

    if (!userId) {
      router.push("/login?next=/start");
      return;
    }

    setSubmitting(true);
    try {
      const threadId = await createConversation({
        title: draft.title,
        content: draft.content,
        category: draft.category,
        imageUrl,
        entryMode: draft.entryMode,
      });
      window.localStorage.removeItem(DRAFT_KEY);
      router.push(`/threads/${threadId}`);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "The conversation could not be posted.",
      );
      setSubmitting(false);
    }
  };

  const insertMarkdown = (before: string, after = before, fallback = "text") => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = draft.content.slice(start, end) || fallback;
    const next = `${draft.content.slice(0, start)}${before}${selected}${after}${draft.content.slice(end)}`;
    updateDraft("content", next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  };

  return (
    <main className="composer-page">
      <Link href="/" className="back-link">
        <ArrowLeftIcon />
        Back to the community
      </Link>

      <div className="composer-heading">
        <p className="section-kicker">Open a new loop</p>
        <h1>What do you want to talk about?</h1>
        <p>
          Give people enough context to join in. You can keep your name attached
          or begin without it and claim the conversation later if it resonates.
        </p>
      </div>

      <form className="composer-layout" onSubmit={submit}>
        <div className="composer-main">
          <label className="composer-field">
            <span>Title</span>
            <input
              type="text"
              value={draft.title}
              onChange={(event) => updateDraft("title", event.target.value)}
              placeholder="A question or thought worth opening up"
              maxLength={140}
              disabled={submitting}
            />
            <small>{draft.title.length}/140</small>
          </label>

          <div className="composer-field">
            <span>Context</span>
            <div className="markdown-editor">
              <div className="markdown-toolbar" aria-label="Markdown formatting">
                <button
                  type="button"
                  onClick={() => insertMarkdown("**", "**", "bold text")}
                  aria-label="Bold"
                >
                  <BoldIcon />
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("_", "_", "italic text")}
                  aria-label="Italic"
                >
                  <ItalicIcon />
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("[", "](https://)", "link text")}
                  aria-label="Link"
                >
                  <LinkIcon />
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n- ", "", "list item")}
                  aria-label="Bulleted list"
                >
                  <ListBulletIcon />
                </button>
                <button
                  type="button"
                  className="preview-toggle"
                  aria-pressed={previewing}
                  onClick={() => setPreviewing((value) => !value)}
                >
                  <EyeIcon />
                  {previewing ? "Write" : "Preview"}
                </button>
              </div>
              {previewing ? (
                <div className="markdown-preview">
                  {draft.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {draft.content}
                    </ReactMarkdown>
                  ) : (
                    <p>Nothing to preview yet.</p>
                  )}
                </div>
              ) : (
                <textarea
                  ref={textareaRef}
                  value={draft.content}
                  onChange={(event) => updateDraft("content", event.target.value)}
                  placeholder="What are you thinking, and what would you like to hear from others?"
                  rows={10}
                  maxLength={10000}
                  disabled={submitting}
                />
              )}
            </div>
          </div>

          <fieldset className="composer-fieldset">
            <legend>Choose one category</legend>
            <div className="composer-category-grid">
              {COMMUNITY_CATEGORIES.map((item) => (
                <label
                  key={item.name}
                  className="composer-category"
                  data-selected={draft.category === item.name}
                >
                  <input
                    type="radio"
                    name="category"
                    value={item.name}
                    checked={draft.category === item.name}
                    onChange={() => updateDraft("category", item.name)}
                  />
                  <span className={`category-mark tone-${item.tone}`}>
                    <CategoryMark category={item.name} />
                  </span>
                  <span>{item.name}</span>
                  {draft.category === item.name ? <CheckIcon /> : null}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="composer-field">
            <span>Image <em>optional</em></span>
            {imageUrl ? (
              <div className="composer-image-preview">
                <Image src={imageUrl} alt="Attachment preview" fill sizes="640px" />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl(null);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  aria-label="Remove image"
                >
                  <XMarkIcon />
                </button>
              </div>
            ) : (
              <button
                className="image-upload"
                type="button"
                disabled={uploading || submitting}
                onClick={() => inputRef.current?.click()}
              >
                <PhotoIcon />
                <span>
                  <strong>{uploading ? "Uploading…" : "Add an image"}</strong>
                  <small>PNG, JPG, GIF or WebP · up to 10 MB</small>
                </span>
              </button>
            )}
            <input
              ref={inputRef}
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={uploadImage}
            />
          </div>
        </div>

        <aside className="composer-side">
          <fieldset className="identity-choice">
            <legend>How will you start?</legend>
            <label data-selected={draft.entryMode === "public"}>
              <input
                type="radio"
                name="identity"
                checked={draft.entryMode === "public"}
                onChange={() => updateDraft("entryMode", "public")}
              />
              <span className="identity-avatar">
                {(displayName || "You").slice(0, 1).toUpperCase()}
              </span>
              <span>
                <strong>{displayName || "Your public identity"}</strong>
                <small>
                  {displayName
                    ? "Your name and profile appear immediately"
                    : "Your public profile appears after you sign in"}
                </small>
              </span>
            </label>
            <label data-selected={draft.entryMode === "anonymous"}>
              <input
                type="radio"
                name="identity"
                checked={draft.entryMode === "anonymous"}
                onChange={() => updateDraft("entryMode", "anonymous")}
              />
              <span className="identity-avatar identity-anonymous">?</span>
              <span>
                <strong>Start as Anonymous 01</strong>
                <small>An upvote can unlock the option to claim it later</small>
              </span>
            </label>
          </fieldset>

          <p className="privacy-note">
            Anonymous hides your public profile. Your contribution remains linked
            to your account for moderation and safety. Claiming is always your
            choice.
          </p>

          {error ? (
            <p className="composer-error" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="button button-primary composer-submit"
            disabled={
              submitting ||
              uploading ||
              !draft.title.trim() ||
              !draft.content.trim() ||
              !draft.category ||
              !draft.entryMode
            }
          >
            {submitting
              ? "Opening conversation…"
              : userId
                ? "Open conversation"
                : "Continue to sign in"}
          </button>
          {!draft.title.trim() ||
          !draft.content.trim() ||
          !draft.category ||
          !draft.entryMode ? (
            <p className="publish-requirements">
              Add a title, context, category, and identity to continue.
            </p>
          ) : null}
          <p className="draft-status">
            {hydrated ? "Draft saved on this device" : "Recovering your draft…"}
          </p>
        </aside>
      </form>
    </main>
  );
}
