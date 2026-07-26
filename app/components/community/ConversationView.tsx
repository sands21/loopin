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
  ArrowLeftIcon,
  ArrowUpIcon,
  BellIcon,
  ChatBubbleOvalLeftIcon,
  CheckCircleIcon,
  LockClosedIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";

import { LoopMark } from "@/app/components/brand/LoopMark";
import { CategoryMark } from "@/app/components/community/CategoryMark";
import {
  claimConversationIdentity,
  createReply,
} from "@/lib/community-actions";
import type {
  IdentityEntryMode,
  PublicAuthor,
  PublicConversation,
  PublicConversationPost,
} from "@/lib/community-types";
import { getCategoryDefinition } from "@/lib/community-categories";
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

function Avatar({
  name,
  src,
  anonymous = false,
}: {
  name: string;
  src: string | null;
  anonymous?: boolean;
}) {
  return (
    <span className={`conversation-avatar ${anonymous ? "anonymous" : ""}`}>
      {src ? (
        <Image src={src} alt="" width={36} height={36} />
      ) : anonymous ? (
        name.match(/\d+/)?.[0] ?? "?"
      ) : (
        name.slice(0, 2)
      )}
    </span>
  );
}

function AuthorByline({
  author,
  compact = false,
}: {
  author: PublicAuthor;
  compact?: boolean;
}) {
  const name =
    author.kind === "anonymous" && author.isYou
      ? `You · ${author.name}`
      : author.name;

  return (
    <>
      <strong>{name}</strong>
      {author.isModerator ? <span className="mod-badge">MOD</span> : null}
      {author.kind === "claimed" ? (
        <span
          className={`claimed-badge ${compact ? "claimed-badge-compact" : ""}`}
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
  onClose,
  onConfirm,
}: {
  open: boolean;
  aliasNumber: number | null;
  contributionCount: number;
  busy: boolean;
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

function PostItem({
  post,
  isAuthenticated,
  nested,
  onReply,
  onVote,
}: {
  post: PublicConversationPost;
  isAuthenticated: boolean;
  nested?: boolean;
  onReply: (post: PublicConversationPost) => void;
  onVote: (post: PublicConversationPost) => void;
}) {
  return (
    <article className={`conversation-post ${nested ? "post-nested" : ""}`}>
      <Avatar
        name={post.author.name}
        src={post.author.avatarUrl}
        anonymous={post.author.isAnonymous}
      />
      <div className="post-body">
        <div className="post-byline">
          <AuthorByline author={post.author} compact />
          <span>·</span>
          <time dateTime={post.createdAt}>{relativeDate(post.createdAt)}</time>
          {post.isSolution ? (
            <span className="solution-badge">
              <CheckCircleIcon />
              Helpful answer
            </span>
          ) : null}
        </div>
        <div className="markdown-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
        </div>
        {post.imageUrl ? (
          <a
            className="post-image"
            href={post.imageUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Image src={post.imageUrl} alt="" fill sizes="(max-width: 720px) 90vw, 620px" />
          </a>
        ) : null}
        <div className="post-actions">
          {!nested ? (
            <button type="button" onClick={() => onReply(post)}>
              <ChatBubbleOvalLeftIcon />
              Reply
            </button>
          ) : null}
          <button
            type="button"
            aria-pressed={post.viewer.hasUpvoted}
            disabled={post.viewer.ownsPost}
            onClick={() => {
              if (!isAuthenticated) {
                window.location.href = `/login?next=${encodeURIComponent(
                  window.location.pathname,
                )}`;
                return;
              }
              onVote(post);
            }}
          >
            <ArrowUpIcon />
            {post.upvoteCount}
          </button>
        </div>
      </div>
    </article>
  );
}

export function ConversationView({
  initialConversation,
}: {
  initialConversation: PublicConversation;
}) {
  const router = useRouter();
  const replyFormRef = useRef<HTMLDivElement>(null);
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
  const roots = useMemo(
    () => conversation.posts.filter((post) => !post.parentId),
    [conversation.posts],
  );
  const repliesByParent = useMemo(() => {
    const grouped = new Map<string, PublicConversationPost[]>();
    for (const post of conversation.posts) {
      if (!post.parentId) continue;
      grouped.set(post.parentId, [...(grouped.get(post.parentId) ?? []), post]);
    }
    return grouped;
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

  const chooseReply = (post: PublicConversationPost) => {
    if (!requireAuth()) return;
    setReplyingTo(post);
    requestAnimationFrame(() =>
      replyFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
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
    setMessage(null);
    try {
      await claimConversationIdentity(conversation.thread.id);
      setClaimDialogOpen(false);
      setClaimPromptDismissed(false);
      setMessage("Your identity is now public across this conversation.");
      window.dispatchEvent(new Event("loopin:identity-changed"));
      router.refresh();
    } catch (error) {
      setMessage(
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

  return (
    <main className="conversation-page">
      <Link href="/" className="back-link">
        <ArrowLeftIcon />
        Back to the community
      </Link>

      <article className="conversation-opening">
        <div className="conversation-context">
          <span className={`category-mark category-mark-small tone-${category.tone}`}>
            <CategoryMark category={conversation.thread.category} />
          </span>
          <span>{conversation.thread.category}</span>
          {conversation.thread.isPinned ? <span>· Pinned</span> : null}
          {conversation.thread.isLocked ? <span>· Locked</span> : null}
        </div>

        <h1>{conversation.thread.title}</h1>
        <div className="opening-content markdown-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {conversation.thread.content}
          </ReactMarkdown>
        </div>

        {conversation.thread.imageUrl ? (
          <a
            href={conversation.thread.imageUrl}
            target="_blank"
            rel="noreferrer"
            className="opening-image"
          >
            <Image
              src={conversation.thread.imageUrl}
              alt=""
              fill
              priority
              sizes="(max-width: 840px) 94vw, 820px"
            />
          </a>
        ) : null}

        <div className="opening-meta">
          <Avatar
            name={conversation.thread.author.name}
            src={conversation.thread.author.avatarUrl}
            anonymous={conversation.thread.author.isAnonymous}
          />
          <div>
            <span>
              <AuthorByline author={conversation.thread.author} />
            </span>
            <time dateTime={conversation.thread.createdAt}>
              {relativeDate(conversation.thread.createdAt)}
            </time>
          </div>
          <div className="opening-actions">
            <button
              type="button"
              aria-pressed={conversation.thread.viewer.hasUpvoted}
              disabled={conversation.thread.viewer.ownsThread}
              onClick={toggleThreadVote}
            >
              <ArrowUpIcon />
              {conversation.thread.upvoteCount}
            </button>
            <button
              type="button"
              aria-pressed={conversation.thread.viewer.isFollowing}
              onClick={toggleFollow}
            >
              <BellIcon />
              {conversation.thread.viewer.isFollowing ? "Following" : "Follow"}
            </button>
          </div>
        </div>

        {conversation.viewer.canModerate ? (
          <div className="moderation-strip">
            <span>Moderator tools</span>
            <button type="button" disabled={busy} onClick={() => moderate("is_pinned")}>
              {conversation.thread.isPinned ? "Unpin" : "Pin"}
            </button>
            <button type="button" disabled={busy} onClick={() => moderate("is_locked")}>
              {conversation.thread.isLocked ? "Unlock" : "Lock"}
            </button>
          </div>
        ) : null}
      </article>

      {conversation.viewer.identity.state === "anonymous_claimable" &&
      !claimPromptDismissed ? (
        <section className="claim-ready" aria-labelledby="claim-ready-title">
          <div className="claim-ready-mark">
            <LoopMark />
          </div>
          <div>
            <p className="section-kicker">Your identity in this conversation</p>
            <h2 id="claim-ready-title">
              Someone found your contribution worth backing.
            </h2>
            <p>
              Anonymous{" "}
              {String(
                conversation.viewer.identity.aliasNumber ?? 0,
              ).padStart(2, "0")}{" "}
              can now be claimed—or it can stay anonymous for as long as you
              like.
            </p>
          </div>
          <div className="claim-ready-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => setClaimDialogOpen(true)}
            >
              Review claim
            </button>
            <button
              type="button"
              onClick={() => setClaimPromptDismissed(true)}
            >
              Stay anonymous
            </button>
          </div>
        </section>
      ) : conversation.viewer.identity.state === "anonymous_locked" ? (
        <div className="identity-status-note">
          <LoopMark accent={false} />
          <p>
            You’re Anonymous{" "}
            {String(
              conversation.viewer.identity.aliasNumber ?? 0,
            ).padStart(2, "0")}{" "}
            here. An upvote on one of your contributions will let you claim this
            identity.
          </p>
        </div>
      ) : null}

      <section className="conversation-replies" aria-labelledby="reply-heading">
        <div className="replies-heading">
          <h2 id="reply-heading">
            {conversation.posts.length}{" "}
            {conversation.posts.length === 1 ? "reply" : "replies"}
          </h2>
          <p>One level of replies keeps the conversation readable.</p>
        </div>

        {roots.length ? (
          <div className="post-list">
            {roots.map((post) => (
              <div key={post.id}>
                <PostItem
                  post={post}
                  isAuthenticated={conversation.viewer.isAuthenticated}
                  onReply={chooseReply}
                  onVote={togglePostVote}
                />
                {(repliesByParent.get(post.id) ?? []).map((child) => (
                  <PostItem
                    key={child.id}
                    post={child}
                    nested
                    isAuthenticated={conversation.viewer.isAuthenticated}
                    onReply={chooseReply}
                    onVote={togglePostVote}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="conversation-zero">
            <ChatBubbleOvalLeftIcon />
            <div>
              <h3>No replies yet</h3>
              <p>The opening thought is here. The next voice could be yours.</p>
            </div>
          </div>
        )}
      </section>

      {conversation.thread.isLocked ? (
        <div className="reply-closed">
          <LockClosedIcon />
          <div>
            <h2>This conversation is closed</h2>
            <p>It remains public to read, but it is not accepting new replies.</p>
          </div>
        </div>
      ) : conversation.viewer.isAuthenticated ? (
        <section ref={replyFormRef} className="reply-composer" aria-labelledby="write-reply">
          <div className="reply-composer-heading">
            <div>
              <h2 id="write-reply">
                {replyingTo
                  ? `Reply to ${replyingTo.author.name}`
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
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Write a thoughtful reply…"
              rows={6}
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
            {message ? <p className="reply-message" role="status">{message}</p> : null}
          </form>
        </section>
      ) : (
        <div className="join-conversation">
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

      <ClaimDialog
        open={claimDialogOpen}
        aliasNumber={conversation.viewer.identity.aliasNumber}
        contributionCount={conversation.viewer.identity.contributionCount}
        busy={busy}
        onClose={() => setClaimDialogOpen(false)}
        onConfirm={claimIdentity}
      />
    </main>
  );
}
