"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BoldIcon,
  ItalicIcon,
  LinkIcon,
  ListBulletIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { COMMUNITY_CATEGORIES } from "@/lib/community-categories";
import { createConversation } from "@/lib/community-actions";
import type {
  CommunityCategory,
  IdentityEntryMode,
} from "@/lib/community-types";
import { loopArc, pointOnLoop } from "@/lib/loop-geometry";
import { supabase } from "@/lib/supabase/client";

const DRAFT_KEY = "loopin:new-conversation";
const TITLE_LIMIT = 140;
const TITLE_PROMPT = "What do you want to talk about?";
const OPENING_PROMPT =
  "Give people enough to answer. What happened, and what do you want to know?";

type Draft = {
  title: string;
  content: string;
  category: CommunityCategory | null;
  entryMode: IdentityEntryMode | null;
  imageUrl: string | null;
  savedAt: number | null;
};

const emptyDraft: Draft = {
  title: "",
  content: "",
  category: null,
  entryMode: null,
  imageUrl: null,
  savedAt: null,
};

function forgetDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage can be blocked. That must not look like a failed post.
  }
}

/** The new conversation's loop: the open seat moves on once you take yours. */
function StartLoop({
  category,
  seat,
  anonymous,
}: {
  category: CommunityCategory | null;
  seat: string | null;
  anonymous: boolean;
}) {
  const [openX, openY] = pointOnLoop(200, 168, 134);
  const [seatX, seatY] = pointOnLoop(50, 42, 134);
  return (
    <div className="start-loop" data-seated={Boolean(seat)} aria-hidden="true">
      <svg viewBox="0 0 400 400">
        <circle className="loop-ring-free" cx="200" cy="200" r="168" />
        <path className="start-loop-track" d={loopArc(200, 168, 110, 158)} />
        <circle className="start-loop-open" cx={openX} cy={openY} r="25" />
      </svg>
      {category ? <CategoryMark category={category} /> : null}
      {seat ? (
        <span
          className={`voice-seat voice-0 ${anonymous ? "anonymous" : ""}`}
          style={{ left: `${seatX}%`, top: `${seatY}%` }}
        >
          {seat}
        </span>
      ) : null}
    </div>
  );
}

export function StartConversation({
  userId,
  displayName,
  avatarUrl,
}: {
  userId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [foundDraft, setFoundDraft] = useState(false);
  const [clearedDraft, setClearedDraft] = useState<Draft | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (!saved) return;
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
      setFoundDraft(Boolean(parsed.title?.trim() || parsed.content?.trim()));
    } catch {
      // A broken local draft should never block the composer.
    }
  }, []);

  useEffect(() => {
    if (!draft.savedAt) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [draft]);

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setClearedDraft(null);
    setDraft((current) => ({ ...current, [key]: value, savedAt: Date.now() }));
  };

  const startOver = () => {
    forgetDraft();
    setClearedDraft(draft);
    setDraft(emptyDraft);
    setFoundDraft(false);
    setPreviewing(false);
  };

  const undoStartOver = () => {
    if (!clearedDraft) return;
    setDraft({ ...clearedDraft, savedAt: clearedDraft.savedAt ?? Date.now() });
    setClearedDraft(null);
    setFoundDraft(true);
  };

  const chooseImage = () => {
    if (!userId) {
      setImageError("Sign in before adding an image. Your draft will stay here.");
      return;
    }
    inputRef.current?.click();
  };

  const uploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!userId || !file) return;

    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setImageError("Choose an image under 10 MB.");
      return;
    }

    setUploading(true);
    setImageError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("uploads")
        .upload(path, file);
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("uploads").getPublicUrl(path);
      updateDraft("imageUrl", data.publicUrl);
    } catch (uploadError) {
      setImageError(
        uploadError instanceof Error
          ? uploadError.message
          : "The image could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  };

  // A saved draft can hold a category that no longer exists.
  const chosenCategory = COMMUNITY_CATEGORIES.find(
    (item) => item.name === draft.category,
  );
  const missing = [
    draft.title.trim() ? null : { label: "A title", field: "start-title" },
    chosenCategory ? null : { label: "A category", field: "start-category" },
    draft.entryMode
      ? null
      : { label: "A name, or no name", field: "start-identity" },
    draft.content.trim()
      ? null
      : { label: "Your opening", field: "start-opening" },
  ].filter((item) => item !== null);

  const goToField = (field: string) => {
    if (field === "start-opening") setPreviewing(false);
    requestAnimationFrame(() => document.getElementById(field)?.focus());
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const { title, content, category, entryMode, imageUrl } = draft;
    if (missing.length || !category || !entryMode || uploading || submitting) {
      return;
    }

    if (!userId) {
      router.push("/login?next=/start");
      return;
    }

    setSubmitting(true);
    try {
      const threadId = await createConversation({
        title,
        content,
        category,
        imageUrl,
        entryMode,
      });
      forgetDraft();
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

  const tone = chosenCategory?.tone ?? "none";
  const anonymous = draft.entryMode === "anonymous";
  const initial = displayName ? displayName.slice(0, 1).toUpperCase() : "You";
  const seat = draft.entryMode ? (anonymous ? "01" : initial) : null;
  const hasWriting = Boolean(draft.title.trim() || draft.content.trim());

  return (
    <main className="boxes-page">
      <form onSubmit={submit}>
        <section className={`conversation-head start-head tone-${tone}`}>
          <div className="start-top">
            <Link href="/" className="conversation-back">
              {hasWriting ? "Leave, keep the draft" : "Back to the community"}
            </Link>
            <p className="start-found" role="status">
              {clearedDraft ? (
                <>
                  Draft cleared.{" "}
                  <button type="button" onClick={undoStartOver}>
                    Undo
                  </button>
                </>
              ) : foundDraft ? (
                <>
                  You left this here{" "}
                  {draft.savedAt
                    ? formatDistanceToNow(draft.savedAt, { addSuffix: true })
                    : "earlier"}
                  .{" "}
                  <button type="button" disabled={submitting} onClick={startOver}>
                    Start over
                  </button>
                </>
              ) : null}
            </p>
          </div>

          <h1 className="sr-only">Start a conversation</h1>
          <div className="start-title">
            <label htmlFor="start-title">
              Title
              {draft.title.length > TITLE_LIMIT - 30
                ? ` (${draft.title.length} of ${TITLE_LIMIT})`
                : null}
            </label>
            <div className="grow-field" data-text={draft.title || TITLE_PROMPT}>
              <textarea
                id="start-title"
                rows={1}
                value={draft.title}
                onChange={(event) =>
                  updateDraft("title", event.target.value.replace(/\n/g, " "))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                placeholder={TITLE_PROMPT}
                maxLength={TITLE_LIMIT}
                disabled={submitting}
              />
            </div>
          </div>

          <fieldset className="start-categories" disabled={submitting}>
            <legend>Category</legend>
            <div>
              {COMMUNITY_CATEGORIES.map((item, index) => (
                <label key={item.name} className={`tone-${item.tone}`}>
                  <input
                    id={index === 0 ? "start-category" : undefined}
                    type="radio"
                    name="category"
                    value={item.name}
                    checked={draft.category === item.name}
                    onChange={() => updateDraft("category", item.name)}
                  />
                  <CategoryMark category={item.name} />
                  <span>{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <StartLoop
            category={chosenCategory?.name ?? null}
            seat={seat}
            anonymous={anonymous}
          />
        </section>

        <div className="conversation-columns start-columns">
          <section
            className={`voice-box voice-opening start-opening ${
              seat ? "voice-0" : "voice-none"
            }`}
          >
            <span
              className={`voice-avatar ${seat ? "" : "empty"} ${
                anonymous ? "anonymous" : ""
              }`}
              aria-hidden="true"
            >
              {seat && !anonymous && avatarUrl ? (
                <Image src={avatarUrl} alt="" width={104} height={104} />
              ) : (
                seat
              )}
            </span>

            <div>
              <fieldset className="start-identity" disabled={submitting}>
                <legend>Who is opening this?</legend>
                <div>
                  <label>
                    <input
                      id="start-identity"
                      type="radio"
                      name="identity"
                      checked={draft.entryMode === "public"}
                      onChange={() => updateDraft("entryMode", "public")}
                    />
                    {displayName || "Your name"}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="identity"
                      checked={anonymous}
                      onChange={() => updateDraft("entryMode", "anonymous")}
                    />
                    Anonymous 01
                  </label>
                </div>
              </fieldset>
              <p className="start-identity-note" role="status">
                {anonymous
                  ? "You can claim it later if someone upvotes it. Others cannot see who you are, but the post stays linked to your account so moderation works."
                  : draft.entryMode
                    ? `Your name and picture show from the start${userId ? "" : ", once you sign in"}.`
                    : "Pick one. It stays the same for this whole conversation."}
              </p>
            </div>

            <div className="start-writing">
              {previewing ? (
                <div className="markdown-content start-preview">
                  {draft.content.trim() ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {draft.content}
                    </ReactMarkdown>
                  ) : (
                    <p>Nothing to preview yet.</p>
                  )}
                </div>
              ) : (
                <>
                  <label htmlFor="start-opening" className="sr-only">
                    Your opening
                  </label>
                  <div
                    className="grow-field"
                    data-text={draft.content || OPENING_PROMPT}
                  >
                    <textarea
                      id="start-opening"
                      ref={textareaRef}
                      rows={1}
                      value={draft.content}
                      onChange={(event) =>
                        updateDraft("content", event.target.value)
                      }
                      placeholder={OPENING_PROMPT}
                      maxLength={10000}
                      disabled={submitting}
                    />
                  </div>
                </>
              )}

              {draft.imageUrl ? (
                <div className="post-image start-image">
                  <Image
                    src={draft.imageUrl}
                    alt="Your attached image"
                    fill
                    sizes="(max-width: 840px) 94vw, 680px"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => updateDraft("imageUrl", null)}
                  >
                    Remove image
                  </button>
                </div>
              ) : null}

              <div className="start-tools" role="group" aria-label="Writing tools">
                {previewing ? null : (
                  <>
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
                      disabled={uploading || submitting}
                      onClick={chooseImage}
                    >
                      <PhotoIcon />
                      {uploading
                        ? "Uploading…"
                        : draft.imageUrl
                          ? "Change image"
                          : "Image"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="start-preview-toggle"
                  onClick={() => setPreviewing((value) => !value)}
                >
                  {previewing ? "Keep writing" : "Preview"}
                </button>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={uploadImage}
              />
              {imageError ? (
                <p className="start-error" role="alert">
                  {imageError}
                </p>
              ) : null}
            </div>
          </section>

          <aside className="start-finish">
            {missing.length ? (
              <div className="start-needed">
                <h2>Still needed</h2>
                <ul>
                  {missing.map((item) => (
                    <li key={item.field}>
                      <button type="button" onClick={() => goToField(item.field)}>
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle className="loop-ring-free" cx="60" cy="60" r="47" />
                </svg>
              </div>
            ) : (
              <button
                type="submit"
                className="start-open"
                disabled={submitting || uploading}
              >
                <strong>
                  {submitting
                    ? "Opening…"
                    : userId
                      ? "Open the conversation"
                      : "Sign in, then open it"}
                </strong>
                <span>
                  {uploading
                    ? "Waiting for your image to finish uploading."
                    : userId
                      ? "It starts with you and one empty seat."
                      : "Your draft waits here. Nothing is posted until you come back and press open."}
                </span>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <path d={loopArc(60, 47, -6, 262)} />
                  <circle
                    className="open-seat"
                    cx={pointOnLoop(60, 47, -50)[0]}
                    cy={pointOnLoop(60, 47, -50)[1]}
                    r="11"
                  />
                </svg>
              </button>
            )}
            <p className="sr-only" role="status">
              {missing.length ? "" : "Everything is ready to open."}
            </p>
            {error ? (
              <p className="start-error" role="alert">
                That did not go through. Your draft is still here. {error}
              </p>
            ) : null}
            <p className="start-saved">
              {saveFailed
                ? "This browser is not saving your draft. Keep this page open."
                : draft.savedAt
                  ? "Saved on this device"
                  : "Your draft saves on this device as you write."}
            </p>
          </aside>
        </div>
      </form>
    </main>
  );
}
