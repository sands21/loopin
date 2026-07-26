"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpIcon,
  ChatBubbleOvalLeftIcon,
  ChevronRightIcon,
  LockClosedIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { LoopMark } from "@/app/components/brand/LoopMark";
import { COMMUNITY_CATEGORIES, getCategoryDefinition } from "@/lib/community-categories";
import type {
  CommunityCategory,
  CommunityLens,
  PublicThread,
} from "@/lib/community-types";
import { voteOnThread } from "@/lib/utils";

const lenses: Array<{ id: CommunityLens; label: string }> = [
  { id: "active", label: "Active" },
  { id: "latest", label: "Latest" },
  { id: "unanswered", label: "Unanswered" },
  { id: "following", label: "Following" },
];

function relativeDate(value: string) {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function visibleAuthorName(thread: PublicThread) {
  if (thread.author.kind === "anonymous" && thread.author.isYou) {
    return `You · ${thread.author.name}`;
  }
  return thread.author.name;
}

function CommunityArt() {
  return (
    <svg viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle
        cx="205"
        cy="136"
        r="89"
        fill="none"
        stroke="var(--loop-blue)"
        strokeWidth="45"
        strokeLinecap="round"
        strokeDasharray="410 150"
        transform="rotate(-37 205 136)"
      />
      <circle cx="293" cy="51" r="23" fill="var(--coral-accent)" />
      <path
        d="M247 213c28 21 60 20 88 0"
        fill="none"
        stroke="var(--canvas)"
        strokeWidth="19"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ThreadRow({
  thread,
  isAuthenticated,
  onVote,
}: {
  thread: PublicThread;
  isAuthenticated: boolean;
  onVote: (thread: PublicThread) => void;
}) {
  const category = getCategoryDefinition(thread.category);
  const canVote = !thread.viewer.ownsThread;

  return (
    <article
      className={`community-thread-row tone-${category.tone}`}
      aria-labelledby={`thread-${thread.id}`}
    >
      <div className="thread-copy">
        <div className="thread-context">
          <span className={`category-mark category-mark-small tone-${category.tone}`}>
            <CategoryMark category={thread.category} />
          </span>
          <span>{thread.category}</span>
          {thread.isPinned ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="thread-status">Pinned</span>
            </>
          ) : null}
          {thread.isLocked ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="thread-status">
                <LockClosedIcon />
                Locked
              </span>
            </>
          ) : null}
        </div>

        <Link
          id={`thread-${thread.id}`}
          href={`/threads/${thread.id}`}
          className="thread-title"
        >
          {thread.title}
        </Link>
        <p className="thread-excerpt">{thread.excerpt}</p>

        <div className="thread-byline">
          <span
            className={`thread-avatar ${
              thread.author.kind === "anonymous" ? "anonymous" : ""
            }`}
            aria-hidden="true"
          >
            {thread.author.avatarUrl ? (
              <Image src={thread.author.avatarUrl} alt="" width={24} height={24} />
            ) : thread.author.kind === "anonymous" ? (
              String(thread.author.aliasNumber ?? 0).padStart(2, "0")
            ) : (
              initials(thread.author.name)
            )}
          </span>
          <span className="thread-author">{visibleAuthorName(thread)}</span>
          {thread.author.isModerator ? <span className="mod-badge">MOD</span> : null}
          {thread.author.kind === "claimed" ? (
            <span
              className="claimed-badge"
              title="Originally anonymous, then claimed by its author"
            >
              Claimed
            </span>
          ) : null}
          <span aria-hidden="true">·</span>
          <time dateTime={thread.lastPostAt ?? thread.createdAt}>
            {relativeDate(thread.lastPostAt ?? thread.createdAt)}
          </time>
        </div>
      </div>

      {thread.imageUrl ? (
        <Link
          href={`/threads/${thread.id}`}
          className="thread-image"
          aria-label={`Open ${thread.title}`}
        >
          <Image src={thread.imageUrl} alt="" fill sizes="112px" />
        </Link>
      ) : null}

      <div className="thread-stats" aria-label="Conversation activity">
        <span className="thread-stat">
          <ChatBubbleOvalLeftIcon />
          <span>{thread.replyCount}</span>
          <span className="sr-only">
            {thread.replyCount === 1 ? "reply" : "replies"}
          </span>
        </span>
        <button
          type="button"
          className="thread-stat thread-vote"
          aria-pressed={thread.viewer.hasUpvoted}
          disabled={!canVote}
          title={
            canVote
              ? thread.viewer.hasUpvoted
                ? "Remove upvote"
                : "Upvote this conversation"
              : "You cannot upvote your own conversation"
          }
          onClick={() => {
            if (!isAuthenticated) {
              window.location.href = `/login?next=${encodeURIComponent("/")}`;
              return;
            }
            onVote(thread);
          }}
        >
          <ArrowUpIcon />
          <span>{thread.upvoteCount}</span>
          <span className="sr-only">upvotes</span>
        </button>
      </div>
    </article>
  );
}

export function CommunityHome({
  initialThreads,
  isAuthenticated,
  initialLens = "active",
}: {
  initialThreads: PublicThread[];
  isAuthenticated: boolean;
  initialLens?: CommunityLens;
}) {
  const router = useRouter();
  const [threads, setThreads] = useState(initialThreads);
  const [lens, setLens] = useState<CommunityLens>(initialLens);
  const [category, setCategory] = useState<CommunityCategory | null>(null);
  const [, startTransition] = useTransition();

  const visibleThreads = useMemo(() => {
    let result = category
      ? threads.filter((thread) => thread.category === category)
      : [...threads];

    if (lens === "unanswered") {
      result = result.filter((thread) => thread.replyCount === 0);
    } else if (lens === "following") {
      result = result.filter((thread) => thread.viewer.isFollowing);
    }

    result.sort((a, b) => {
      if (lens === "latest") {
        return +new Date(b.createdAt) - +new Date(a.createdAt);
      }
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (
        +new Date(b.lastPostAt ?? b.createdAt) -
        +new Date(a.lastPostAt ?? a.createdAt)
      );
    });

    return result;
  }, [category, lens, threads]);

  const updateLens = (nextLens: CommunityLens) => {
    setLens(nextLens);
    startTransition(() => {
      const query = nextLens === "active" ? "/" : `/?view=${nextLens}`;
      router.replace(query, { scroll: false });
    });
  };

  const handleVote = async (thread: PublicThread) => {
    const wasUpvoted = thread.viewer.hasUpvoted;
    setThreads((current) =>
      current.map((item) =>
        item.id === thread.id
          ? {
              ...item,
              upvoteCount: Math.max(0, item.upvoteCount + (wasUpvoted ? -1 : 1)),
              viewer: { ...item.viewer, hasUpvoted: !wasUpvoted },
            }
          : item,
      ),
    );

    try {
      const result = await voteOnThread(thread.id, 1);
      setThreads((current) =>
        current.map((item) =>
          item.id === thread.id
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
      );
    } catch {
      setThreads((current) =>
        current.map((item) =>
          item.id === thread.id
            ? {
                ...item,
                upvoteCount: Math.max(
                  0,
                  item.upvoteCount + (wasUpvoted ? 1 : -1),
                ),
                viewer: { ...item.viewer, hasUpvoted: wasUpvoted },
              }
            : item,
        ),
      );
    }
  };

  const boardTitle =
    lens === "following"
      ? "Conversations you follow"
      : lens === "unanswered"
        ? "Waiting for a reply"
        : lens === "latest"
          ? "Freshly opened"
          : "Around the community";

  return (
    <div className="community-page">
      <section className="community-masthead" aria-labelledby="community-title">
        <div className="masthead-copy">
          <div className="masthead-eyebrow">
            <LoopMark accent={false} />
            The community
          </div>
          <h1 id="community-title">Have you been Loopin?</h1>
          <p>
            Start without your name. If your thought resonates, you can claim
            it—or leave it anonymous.
          </p>
          <Link href="/start" className="button button-primary">
            Start a conversation
            <ChevronRightIcon />
          </Link>
        </div>
        <div className="masthead-art">
          <CommunityArt />
        </div>
      </section>

      <section className="community-section" aria-labelledby="conversation-view">
        <h2 className="section-kicker" id="conversation-view">
          View conversations
        </h2>
        <div className="lens-bar">
          <div className="feed-lenses" role="tablist" aria-label="Conversation view">
            {lenses.map((item) => (
              <button
                key={item.id}
                className="feed-lens"
                type="button"
                role="tab"
                aria-selected={lens === item.id}
                onClick={() => updateLens(item.id)}
              >
                {lens === item.id ? <LoopMark accent={false} /> : null}
                {item.label}
              </button>
            ))}
          </div>
          <p className="feed-summary" aria-live="polite">
            {visibleThreads.length}{" "}
            {visibleThreads.length === 1 ? "conversation" : "conversations"}
          </p>
        </div>
      </section>

      <section className="community-section" aria-labelledby="category-label">
        <h2 className="section-kicker" id="category-label">
          Wander by category
        </h2>
        <div className="category-grid">
          {COMMUNITY_CATEGORIES.map((item) => {
            const selected = category === item.name;
            return (
              <button
                key={item.name}
                type="button"
                className="category-tile"
                aria-pressed={selected}
                onClick={() => setCategory(selected ? null : item.name)}
                title={item.description}
              >
                <span className={`category-mark tone-${item.tone}`}>
                  <CategoryMark category={item.name} />
                </span>
                <span>{item.shortName}</span>
              </button>
            );
          })}
        </div>
        <p className="category-description">
          {category
            ? getCategoryDefinition(category).description
            : "Pick a place to narrow the board—or leave it open and see everything."}
        </p>
      </section>

      <section className="community-board" aria-labelledby="board-title">
        <div className="board-heading">
          <h2 id="board-title">{boardTitle}</h2>
          <p>
            {category ? `${category}, ` : ""}
            {lens === "active" ? "ordered by recent activity" : "your current view"}
          </p>
        </div>

        {visibleThreads.length ? (
          <div className="community-thread-list">
            {visibleThreads.map((thread) => (
              <ThreadRow
                key={thread.id}
                thread={thread}
                isAuthenticated={isAuthenticated}
                onVote={handleVote}
              />
            ))}
          </div>
        ) : (
          <div className="empty-board">
            <LoopMark />
            <div>
              <h3>
                {lens === "following" && !isAuthenticated
                  ? "Sign in to find your loops"
                  : "It is quiet here—for now"}
              </h3>
              <p>
                {lens === "following" && !isAuthenticated
                  ? "Following is personal, so we need to know who you are first."
                  : category
                    ? `No ${category.toLowerCase()} conversations match this view yet.`
                    : "There is no conversation in this view yet. You could open the first one."}
              </p>
            </div>
            <Link
              href={lens === "following" && !isAuthenticated ? "/login" : "/start"}
              className="button button-soft"
            >
              {lens === "following" && !isAuthenticated ? "Sign in" : "Start one"}
              {lens === "following" && !isAuthenticated ? null : <PlusIcon />}
            </Link>
          </div>
        )}
      </section>

      {visibleThreads.length ? (
        <div className="quiet-ending">
          <LoopMark />
          <div>
            <h3>You have reached the quiet end.</h3>
            <p>That is the whole community right now. Honest and unpadded.</p>
          </div>
          <Link href="/start" className="button button-soft">
            Add a conversation
          </Link>
        </div>
      ) : null}
    </div>
  );
}
