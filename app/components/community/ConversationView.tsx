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

import { CategoryMark } from "@/app/components/community/CategoryMark";
import type {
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
      {src ? <Image src={src} alt="" width={36} height={36} /> : name.slice(0, 2)}
    </span>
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
          <strong>{post.author.name}</strong>
          {post.author.isModerator ? <span className="mod-badge">MOD</span> : null}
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
  const [replyAnonymous, setReplyAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => setConversation(initialConversation), [initialConversation]);

  const category = getCategoryDefinition(conversation.thread.category);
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
      await voteOnThread(conversation.thread.id, 1);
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
      await voteOnPost(post.id, 1);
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
    setBusy(true);
    setMessage(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in to reply.");

      const { error } = await supabase.from("posts").insert({
        thread_id: conversation.thread.id,
        content: reply.trim(),
        user_id: user.id,
        parent_id: replyingTo?.id ?? null,
        image_url: replyImage,
        is_anonymous: replyAnonymous,
        is_solution: false,
      });
      if (error) throw error;

      await supabase
        .from("threads")
        .update({
          post_count: conversation.thread.replyCount + 1,
          last_post_at: new Date().toISOString(),
        })
        .eq("id", conversation.thread.id);

      setReply("");
      setReplyImage(null);
      setReplyingTo(null);
      setMessage("Reply posted.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The reply could not be posted.");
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
              <strong>{conversation.thread.author.name}</strong>
              {conversation.thread.author.isModerator ? (
                <span className="mod-badge">MOD</span>
              ) : null}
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
            <h2 id="write-reply">
              {replyingTo ? `Reply to ${replyingTo.author.name}` : "Add to the conversation"}
            </h2>
            {replyingTo ? (
              <button type="button" onClick={() => setReplyingTo(null)}>
                Cancel reply
              </button>
            ) : null}
          </div>
          <form onSubmit={submitReply}>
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
                <label className="anonymous-reply">
                  <input
                    type="checkbox"
                    checked={replyAnonymous}
                    onChange={(event) => setReplyAnonymous(event.target.checked)}
                  />
                  Reply anonymously
                </label>
              </div>
              <button
                type="submit"
                className="button button-primary"
                disabled={busy || !reply.trim()}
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
    </main>
  );
}
