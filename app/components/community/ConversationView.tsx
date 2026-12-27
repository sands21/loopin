"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUpIcon,
  CheckCircleIcon,
  LockClosedIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";

import { LoopMark } from "@/app/components/brand/LoopMark";
import { CategoryMark } from "@/app/components/community/CategoryMark";
import { LoopRing } from "@/app/components/community/LoopRing";
import {
  claimConversationIdentity,
  createReply,
} from "@/lib/community-actions";
import type {
  IdentityEntryMode,
  PublicAuthor,
  PublicConversation,
  PublicConversationPost,
  PublicThread,
} from "@/lib/community-types";
import { getCategoryDefinition } from "@/lib/community-categories";
import { loopArc, pointOnLoop, seatAngles } from "@/lib/loop-geometry";
import {
  followThread,
  unfollowThread,
  voteOnPost,
  voteOnThread,
} from "@/lib/utils";
import { supabase } from "@/lib/supabase/client";

function relativeDate(date: string) {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

const voiceColours = 6;
const mostSeats = 12;

type Voice = { author: PublicAuthor; key: string; colour: number };

// shortcut: public names are the only public identifier, so two members sharing a
// name and picture count as one voice; key on usernames once they are unique.
function voiceKey(author: PublicAuthor) {
  return author.isAnonymous
    ? `anonymous-${author.aliasNumber}`
    : `${author.name}|${author.avatarUrl}|${Boolean(author.isYou)}`;
}

function authorName(author: PublicAuthor) {
  return author.isYou ? `${author.name} (you)` : author.name;
}

function authorInitial(author: PublicAuthor) {
  return author.isAnonymous
    ? String(author.aliasNumber ?? 0).padStart(2, "0")
    : author.name.slice(0, 1).toUpperCase();
}

function Avatar({ author }: { author: PublicAuthor }) {
  return (
    <span
      className={`voice-avatar ${author.isAnonymous ? "anonymous" : ""}`}
      aria-hidden="true"
    >
      {author.avatarUrl ? (
        <Image src={author.avatarUrl} alt="" width={104} height={104} />
      ) : (
        authorInitial(author)
      )}
    </span>
  );
}

/** The conversation's loop. Each seat picks out one person's contributions. */
function VoiceTable({
  voices,
  selected,
  locked,
  onSelect,
}: {
  voices: Voice[];
  selected: string | null;
  locked: boolean;
  onSelect: (key: string | null) => void;
}) {
  const seated = voices.slice(0, mostSeats);
  const angles = seatAngles(seated.length, 22, 230, 58);
  const [openX, openY] = pointOnLoop(50, 42, -47);
  return (
    <div className="voice-table" role="group" aria-label="People in this conversation">
      <svg viewBox="0 0 400 400" aria-hidden="true">
        <circle className="loop-ring-free" cx="200" cy="200" r="168" />
        <path d={loopArc(200, 168, 2, angles[angles.length - 1] + 16)} />
      </svg>
      {seated.map((voice, index) => {
        const [x, y] = pointOnLoop(50, 42, angles[index]);
        return (
          <button
            key={voice.key}
            type="button"
            className={`voice-seat voice-${voice.colour} ${
              voice.author.isAnonymous ? "anonymous" : ""
            }`}
            style={{ left: `${x}%`, top: `${y}%` }}
            aria-pressed={selected === voice.key}
            aria-label={`Hear only ${authorName(voice.author)}`}
            title={authorName(voice.author)}
            onClick={() => onSelect(selected === voice.key ? null : voice.key)}
          >
            {authorInitial(voice.author)}
          </button>
        );
      })}
      {locked ? null : (
        <a
          href="#reply"
          className="voice-seat voice-seat-open"
          style={{ left: `${openX}%`, top: `${openY}%` }}
          aria-label="Take the open seat and reply"
        />
      )}
      <div className="voice-table-centre">
        <strong>
          {voices.length} {voices.length === 1 ? "person" : "people"}
        </strong>
        {selected ? (
          <button type="button" onClick={() => onSelect(null)}>
            Show everyone
          </button>
        ) : voices.length > 1 ? (
          <span>Tap a seat to hear one voice</span>
        ) : locked ? null : (
          <span>The next seat is open</span>
        )}
      </div>
    </div>
  );
}

function AuthorByline({ author }: { author: PublicAuthor }) {
  return (
    <>
      <strong>{authorName(author)}</strong>
      {author.isModerator ? <span className="mod-badge">MOD</span> : null}
      {author.kind === "claimed" ? (
        <span
          className="claimed-badge"
          title="Originally anonymous, then claimed by its author"
        >
          Claimed
        </span>
      ) : null}
    </>
  );
}

function ClaimDialog({
  open,
  aliasNumber,
  contributionCount,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  aliasNumber: number | null;
  contributionCount: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setAcknowledged(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="claim-dialog"
      onCancel={(event) => {
        if (busy) event.preventDefault();
        else onClose();
      }}
      onClose={() => {
        if (open && !busy) onClose();
      }}
    >
      <div className="claim-dialog-mark">
        <LoopMark />
      </div>
      <p className="section-kicker">A permanent identity change</p>
      <h2>Claim Anonymous {String(aliasNumber ?? 0).padStart(2, "0")}?</h2>
      <p>
        Your public username will replace this anonymous identity on all{" "}
        <strong>
          {contributionCount}{" "}
          {contributionCount === 1 ? "contribution" : "contributions"}
        </strong>{" "}
        you made in this conversation. This cannot be undone.
      </p>
      <label className="claim-acknowledgement">
        <input
          type="checkbox"
          checked={acknowledged}
          disabled={busy}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        <span>
          I understand that all of these contributions will become public under
          my profile.
        </span>
      </label>
      {error ? (
        <p className="reply-message" role="alert">
          {error}
        </p>
      ) : null}
      <div className="claim-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>
          Keep anonymous
        </button>
        <button
          type="button"
          className="button button-primary"
          disabled={busy || !acknowledged}
          onClick={onConfirm}
        >
          {busy ? "Claiming…" : "Claim identity"}
        </button>
      </div>
    </dialog>
  );
}

function VoteButton({
  own,
  pressed,
  count,
  label,
  onVote,
}: {
  own: boolean;
  pressed: boolean;
  count: number;
  label: string;
  onVote: () => void;
}) {
  if (own) {
    return count ? (
      <span>
        {count} {count === 1 ? "upvote" : "upvotes"}
      </span>
    ) : null;
  }
  return (
    <button
      type="button"
      className="box-vote"
      aria-pressed={pressed}
      aria-label={`Upvote ${label}, ${count} so far`}
      onClick={onVote}
    >
      <ArrowUpIcon />
      {count || "Upvote"}
    </button>
  );
}

function PostItem({
  post,
  target,
  colour,
  dimmed,
  locked,
  onReply,
  onVote,
}: {
  post: PublicConversationPost;
  target?: PublicConversationPost;
  colour: number;
  dimmed: boolean;
  locked: boolean;
  onReply: (post: PublicConversationPost) => void;
  onVote: (post: PublicConversationPost) => void;
}) {
  return (
    <article
      id={`post-${post.id}`}
      className={`voice-box voice-${colour} ${dimmed ? "dimmed" : ""}`}
    >
      <Avatar author={post.author} />
      <div className="voice-body">
        <p className="voice-byline">
          <AuthorByline author={post.author} />
          {target ? (
            <a href={`#post-${target.id}`}>to {authorName(target.author)}</a>
          ) : null}
          <time dateTime={post.createdAt}>{relativeDate(post.createdAt)}</time>
          {post.isSolution ? (
            <span className="solution-badge">
              <CheckCircleIcon />
              Helpful answer
            </span>
          ) : null}
        </p>
        <div className="markdown-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
        </div>
        {post.imageUrl ? (
          <a
            className="post-image"
            href={post.imageUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Open the attached image"
          >
            <Image src={post.imageUrl} alt="" fill sizes="(max-width: 720px) 90vw, 620px" />
          </a>
        ) : null}
        <div className="box-footer">
          <VoteButton
            own={post.viewer.ownsPost}
            pressed={post.viewer.hasUpvoted}
            count={post.upvoteCount}
            label={`${post.author.name}’s reply`}
            onVote={() => onVote(post)}
          />
          {locked ? null : (
            <button
              type="button"
              aria-label={`Reply to ${post.author.name}`}
              onClick={() => onReply(post)}
            >
              Reply
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ConversationView({
  initialConversation,
  nextDoor,
}: {
  initialConversation: PublicConversation;
  nextDoor: PublicThread[];
}) {
  const router = useRouter();
  const replyFormRef = useRef<HTMLElement>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [conversation, setConversation] = useState(initialConversation);
  const [replyingTo, setReplyingTo] = useState<PublicConversationPost | null>(null);
  const [reply, setReply] = useState("");
  const [replyImage, setReplyImage] = useState<string | null>(null);
  const [replyEntryMode, setReplyEntryMode] =
    useState<IdentityEntryMode | null>(null);
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [claimPromptDismissed, setClaimPromptDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState(false);
  const [pickedVoice, setPickedVoice] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    setConversation(initialConversation);
    if (initialConversation.viewer.identity.state !== "not_joined") {
      setReplyEntryMode(null);
    }
  }, [initialConversation]);

  const category = getCategoryDefinition(conversation.thread.category);
  const viewerIdentityLabel =
    conversation.viewer.identity.state === "anonymous_locked" ||
    conversation.viewer.identity.state === "anonymous_claimable"
      ? `Anonymous ${String(
          conversation.viewer.identity.aliasNumber ?? 0,
        ).padStart(2, "0")}`
      : conversation.viewer.displayName || "Your public identity";
  const { voices, colourOf } = useMemo(() => {
    const found = new Map<string, Voice>();
    for (const { author } of [conversation.thread, ...conversation.posts]) {
      const key = voiceKey(author);
      if (!found.has(key)) {
        found.set(key, { author, key, colour: found.size % voiceColours });
      }
    }
    return {
      voices: [...found.values()],
      colourOf: (author: PublicAuthor) => found.get(voiceKey(author))!.colour,
    };
  }, [conversation.posts, conversation.thread]);
  // A claim changes a voice's key, so ignore a pick that no longer exists.
  const voice = voices.some(({ key }) => key === pickedVoice) ? pickedVoice : null;
  const isDimmed = (author: PublicAuthor) =>
    voice !== null && voiceKey(author) !== voice;

  /** Every reply sits in its root's branch, however deep its real target is. */
  const { postsById, branches } = useMemo(() => {
    const byId = new Map(conversation.posts.map((post) => [post.id, post]));
    const grouped = new Map<string, PublicConversationPost[]>();
    for (const post of conversation.posts) {
      let root = post;
      while (root.parentId && byId.has(root.parentId)) {
        root = byId.get(root.parentId)!;
      }
      if (root === post) grouped.set(post.id, []);
      else grouped.set(root.id, [...(grouped.get(root.id) ?? []), post]);
    }
    return { postsById: byId, branches: [...grouped] };
  }, [conversation.posts]);

  const requireAuth = () => {
    if (conversation.viewer.isAuthenticated) return true;
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    return false;
  };

  const toggleThreadVote = async () => {
    if (!requireAuth() || conversation.thread.viewer.ownsThread) return;
    const current = conversation.thread.viewer.hasUpvoted;
    setConversation((state) => ({
      ...state,
      thread: {
        ...state.thread,
        upvoteCount: Math.max(0, state.thread.upvoteCount + (current ? -1 : 1)),
        viewer: { ...state.thread.viewer, hasUpvoted: !current },
      },
    }));
    try {
      const result = await voteOnThread(conversation.thread.id, 1);
      setConversation((state) => ({
        ...state,
        thread: {
          ...state.thread,
          upvoteCount: result.upvoteCount,
          viewer: {
            ...state.thread.viewer,
            hasUpvoted: result.hasUpvoted,
          },
        },
      }));
    } catch {
      router.refresh();
    }
  };

  const togglePostVote = async (post: PublicConversationPost) => {
    if (!requireAuth()) return;
    const current = post.viewer.hasUpvoted;
    setConversation((state) => ({
      ...state,
      posts: state.posts.map((item) =>
        item.id === post.id
          ? {
              ...item,
              upvoteCount: Math.max(0, item.upvoteCount + (current ? -1 : 1)),
              viewer: { ...item.viewer, hasUpvoted: !current },
            }
          : item,
      ),
    }));
    try {
      const result = await voteOnPost(post.id, 1);
      setConversation((state) => ({
        ...state,
        posts: state.posts.map((item) =>
          item.id === post.id
            ? {
                ...item,
                upvoteCount: result.upvoteCount,
                viewer: {
                  ...item.viewer,
                  hasUpvoted: result.hasUpvoted,
                },
              }
            : item,
        ),
      }));
    } catch {
      router.refresh();
    }
  };

  const toggleFollow = async () => {
    if (!requireAuth()) return;
    const current = conversation.thread.viewer.isFollowing;
    setConversation((state) => ({
      ...state,
      thread: {
        ...state.thread,
        followCount: Math.max(0, state.thread.followCount + (current ? -1 : 1)),
        viewer: { ...state.thread.viewer, isFollowing: !current },
      },
    }));
    try {
      if (current) await unfollowThread(conversation.thread.id);
      else await followThread(conversation.thread.id);
    } catch {
      router.refresh();
    }
  };

  const chooseReply = (post: PublicConversationPost | null) => {
    if (!requireAuth()) return;
    setReplyingTo(post);
    requestAnimationFrame(() => {
      replyFormRef.current?.scrollIntoView({ block: "center" });
      replyInputRef.current?.focus({ preventScroll: true });
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        window.location.origin + window.location.pathname,
      );
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setMessage("The link could not be copied. You can copy it from the address bar.");
    }
  };

  const uploadReplyImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setMessage("Choose an image under 10 MB.");
      return;
    }
    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error } = await supabase.storage.from("uploads").upload(path, file);
      if (error) throw error;
      setReplyImage(supabase.storage.from("uploads").getPublicUrl(path).data.publicUrl);
    } catch {
      setMessage("The image could not be uploaded.");
    } finally {
      setBusy(false);
    }
  };

  const submitReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!reply.trim() || !requireAuth()) return;
    if (
      conversation.viewer.identity.state === "not_joined" &&
      !replyEntryMode
    ) {
      setMessage("Choose how you will enter this conversation.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await createReply({
        threadId: conversation.thread.id,
        content: reply,
        parentId: replyingTo?.id ?? null,
        imageUrl: replyImage,
        entryMode:
          conversation.viewer.identity.state === "not_joined"
            ? replyEntryMode
            : null,
      });

      setReply("");
      setReplyImage(null);
      setReplyingTo(null);
      setReplyEntryMode(null);
      setMessage("Reply posted.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The reply could not be posted.");
    } finally {
      setBusy(false);
    }
  };

  const claimIdentity = async () => {
    setBusy(true);
    setClaimError(null);
    try {
      await claimConversationIdentity(conversation.thread.id);
      setClaimDialogOpen(false);
      setClaimPromptDismissed(false);
      setJustClaimed(true);
      window.dispatchEvent(new Event("loopin:identity-changed"));
      router.refresh();
    } catch (error) {
      setClaimError(
        error instanceof Error
          ? error.message
          : "This identity could not be claimed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const moderate = async (field: "is_pinned" | "is_locked") => {
    if (!conversation.viewer.canModerate) return;
    const key = field === "is_pinned" ? "isPinned" : "isLocked";
    const next = !conversation.thread[key];
    setBusy(true);
    const { error } = await supabase
      .from("threads")
      .update({ [field]: next })
      .eq("id", conversation.thread.id);
    setBusy(false);
    if (error) {
      setMessage("The moderation change could not be saved.");
      return;
    }
    setConversation((state) => ({
      ...state,
      thread: { ...state.thread, [key]: next },
    }));
  };

  const { thread, viewer } = conversation;
  const alias = `Anonymous ${String(viewer.identity.aliasNumber ?? 0).padStart(2, "0")}`;

  return (
    <div className="boxes-page conversation-boxes">
      <header className={`conversation-head tone-${category.tone}`}>
        <Link href="/" className="conversation-back">
          Back to the community
        </Link>
        <VoiceTable
          voices={voices}
          selected={voice}
          locked={thread.isLocked}
          onSelect={setPickedVoice}
        />
        <div>
          <p className="box-category">
            <CategoryMark category={thread.category} />
            {thread.category}
            {thread.isPinned ? <span>Pinned</span> : null}
            {thread.isLocked ? <span>Locked</span> : null}
          </p>
          <h1>{thread.title}</h1>
        </div>
        <div className="conversation-head-actions">
          <button
            type="button"
            aria-pressed={thread.viewer.isFollowing}
            onClick={toggleFollow}
          >
            {thread.viewer.isFollowing ? "Following" : "Follow"}
          </button>
          <button type="button" onClick={copyLink}>
            <span aria-live="polite">{linkCopied ? "Link copied" : "Copy link"}</span>
          </button>
        </div>
      </header>

      <div className="conversation-columns">
        <div className="conversation-stack">
          <article
            className={`voice-box voice-opening voice-${colourOf(thread.author)} ${
              isDimmed(thread.author) ? "dimmed" : ""
            }`}
          >
            <Avatar author={thread.author} />
            <div className="voice-body">
              <p className="voice-byline">
                <AuthorByline author={thread.author} />
                <time dateTime={thread.createdAt}>{relativeDate(thread.createdAt)}</time>
              </p>
              <div className="markdown-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{thread.content}</ReactMarkdown>
              </div>
              {thread.imageUrl ? (
                <a
                  href={thread.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="post-image"
                  aria-label="Open the attached image"
                >
                  <Image
                    src={thread.imageUrl}
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 840px) 94vw, 680px"
                  />
                </a>
              ) : null}
              <div className="box-footer">
                <VoteButton
                  own={thread.viewer.ownsThread}
                  pressed={thread.viewer.hasUpvoted}
                  count={thread.upvoteCount}
                  label="this conversation"
                  onVote={toggleThreadVote}
                />
                {thread.isLocked ? null : (
                  <button type="button" onClick={() => chooseReply(null)}>
                    Reply
                  </button>
                )}
              </div>
            </div>
          </article>

          {viewer.canModerate ? (
            <div className="moderation-strip">
              <span>Moderator tools</span>
              <button type="button" disabled={busy} onClick={() => moderate("is_pinned")}>
                {thread.isPinned ? "Unpin" : "Pin"}
              </button>
              <button type="button" disabled={busy} onClick={() => moderate("is_locked")}>
                {thread.isLocked ? "Unlock" : "Lock"}
              </button>
            </div>
          ) : null}

          {justClaimed && viewer.identity.state === "claimed" ? (
            <section className="claim-box" role="status">
              <h2>You are {viewer.displayName} here now</h2>
              <p>
                Everything you wrote in this conversation carries your name. Your
                other conversations have not changed.
              </p>
            </section>
          ) : viewer.identity.state === "anonymous_claimable" &&
            !claimPromptDismissed ? (
            <section className="claim-box" aria-labelledby="claim-ready-title">
              <h2 id="claim-ready-title">Someone backed what you wrote</h2>
              <p>
                You are {alias} here. Put your name to it, or leave it as it is.
              </p>
              <div>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => {
                    setClaimError(null);
                    setClaimDialogOpen(true);
                  }}
                >
                  Review claim
                </button>
                <button type="button" onClick={() => setClaimPromptDismissed(true)}>
                  Stay anonymous
                </button>
              </div>
            </section>
          ) : viewer.identity.state === "anonymous_locked" ? (
            <p className="identity-note">
              You are {alias} here. When someone upvotes something you wrote, you can
              put your name to it.
            </p>
          ) : null}

          <h2 className="sr-only">
            {conversation.posts.length}{" "}
            {conversation.posts.length === 1 ? "reply" : "replies"}
          </h2>
          {branches.map(([rootId, replies]) => {
            const root = postsById.get(rootId)!;
            const item = (post: PublicConversationPost) => (
              <PostItem
                key={post.id}
                post={post}
                target={post.parentId ? postsById.get(post.parentId) : undefined}
                colour={colourOf(post.author)}
                dimmed={isDimmed(post.author)}
                locked={thread.isLocked}
                onReply={chooseReply}
                onVote={togglePostVote}
              />
            );
            return (
              <div key={rootId} className="conversation-stack">
                {item(root)}
                {replies.length ? (
                  <div className={`voice-branch voice-${colourOf(root.author)}`}>
                    {replies.map((post) => (
                      <div key={post.id}>{item(post)}</div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          {conversation.posts.length || thread.isLocked ? null : (
            <p className="identity-note">
              No replies yet. The next voice could be yours.
            </p>
          )}

      {conversation.thread.isLocked ? (
        <div className="reply-closed">
          <LockClosedIcon />
          <div>
            <h2>This conversation is closed</h2>
            <p>It remains public to read, but it is not accepting new replies.</p>
          </div>
        </div>
      ) : conversation.viewer.isAuthenticated ? (
        <section
          ref={replyFormRef}
          id="reply"
          className="reply-composer"
          aria-labelledby="write-reply"
        >
          <div className="reply-composer-heading">
            <div>
              <h2 id="write-reply">
                {replyingTo
                  ? `Reply to ${authorName(replyingTo.author)}`
                  : "Add to the conversation"}
              </h2>
              {conversation.viewer.identity.state !== "not_joined" ? (
                <p>
                  Replying as <strong>{viewerIdentityLabel}</strong>
                  {conversation.viewer.identity.state === "claimed"
                    ? " · Claimed"
                    : ""}
                </p>
              ) : null}
            </div>
            {replyingTo ? (
              <button type="button" onClick={() => setReplyingTo(null)}>
                Cancel reply
              </button>
            ) : null}
          </div>
          <form onSubmit={submitReply}>
            {conversation.viewer.identity.state === "not_joined" ? (
              <fieldset className="reply-identity-choice">
                <legend>How will you enter this conversation?</legend>
                <div>
                  <label data-selected={replyEntryMode === "public"}>
                    <input
                      type="radio"
                      name="reply-identity"
                      checked={replyEntryMode === "public"}
                      onChange={() => setReplyEntryMode("public")}
                    />
                    <span className="identity-avatar">
                      {(conversation.viewer.displayName || "You")
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                    <span>
                      <strong>
                        {conversation.viewer.displayName ||
                          "Your public identity"}
                      </strong>
                      <small>Your profile appears on every reply here</small>
                    </span>
                  </label>
                  <label data-selected={replyEntryMode === "anonymous"}>
                    <input
                      type="radio"
                      name="reply-identity"
                      checked={replyEntryMode === "anonymous"}
                      onChange={() => setReplyEntryMode("anonymous")}
                    />
                    <span className="identity-avatar identity-anonymous">?</span>
                    <span>
                      <strong>Join anonymously</strong>
                      <small>
                        An upvote can unlock the option to claim this identity
                      </small>
                    </span>
                  </label>
                </div>
                <p>
                  This choice is fixed for this conversation. Anonymous
                  participation remains linked to your account for moderation
                  and safety.
                </p>
              </fieldset>
            ) : null}
            <textarea
              ref={replyInputRef}
              aria-labelledby="write-reply"
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Add what you would say out loud"
              rows={5}
              maxLength={10000}
            />
            {replyImage ? (
              <div className="reply-image-ready">
                <span>Image attached</span>
                <button type="button" onClick={() => setReplyImage(null)}>
                  Remove
                </button>
              </div>
            ) : null}
            <div className="reply-composer-actions">
              <div>
                <button
                  type="button"
                  className="attach-button"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <PhotoIcon />
                  Image
                </button>
                <input
                  ref={fileInputRef}
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  onChange={uploadReplyImage}
                />
              </div>
              <button
                type="submit"
                className="button button-primary"
                disabled={
                  busy ||
                  !reply.trim() ||
                  (conversation.viewer.identity.state === "not_joined" &&
                    !replyEntryMode)
                }
              >
                {busy ? "Posting…" : "Post reply"}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <div id="reply" className="join-conversation">
          <div>
            <h2>Want to add something?</h2>
            <p>Reading is public. Sign in only when you want to participate.</p>
          </div>
          <Link
            href={`/login?next=${encodeURIComponent(`/threads/${conversation.thread.id}`)}`}
            className="button button-primary"
          >
            Sign in to reply
          </Link>
        </div>
      )}
          {message ? (
            <p className="reply-message" role="status">
              {message}
            </p>
          ) : null}
        </div>

        {nextDoor.length ? (
          <aside className="next-door" aria-labelledby="next-door-title">
            <h2 id="next-door-title">Next door</h2>
            {nextDoor.map((other) => (
              <Link
                key={other.id}
                href={`/threads/${other.id}`}
                className={`tone-${getCategoryDefinition(other.category).tone}`}
              >
                <LoopRing
                  people={other.participants}
                  total={other.participantCount}
                  category={other.category}
                  locked={other.isLocked}
                />
                <span>{other.title}</span>
              </Link>
            ))}
          </aside>
        ) : null}
      </div>

      <ClaimDialog
        open={claimDialogOpen}
        aliasNumber={conversation.viewer.identity.aliasNumber}
        contributionCount={conversation.viewer.identity.contributionCount}
        busy={busy}
        error={claimError}
        onClose={() => setClaimDialogOpen(false)}
        onConfirm={claimIdentity}
      />
    </div>
  );
}
