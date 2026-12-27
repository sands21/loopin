"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpIcon } from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { ConnectionLost } from "@/app/components/community/ConnectionLost";
import { LoopRing } from "@/app/components/community/LoopRing";
import { COMMUNITY_CATEGORIES, getCategoryDefinition } from "@/lib/community-categories";
import type {
  CommunityCategory,
  CommunityLens,
  PublicPerson,
  PublicThread,
} from "@/lib/community-types";
import { loopArc, pointOnLoop, seatAngles } from "@/lib/loop-geometry";
import { voteOnThread } from "@/lib/utils";

const lenses: Array<{ id: CommunityLens; label: string }> = [
  { id: "active", label: "Active" },
  { id: "latest", label: "Latest" },
  { id: "unanswered", label: "Unanswered" },
  { id: "following", label: "Following" },
];

/** Column spans out of 12, by how many boxes there are. The last is always Start. */
const boxSpans: Record<number, number[]> = {
  1: [12],
  2: [7, 5],
  3: [4, 3, 5],
  4: [5, 7, 7, 5],
  5: [7, 5, 4, 3, 5],
  6: [5, 4, 3, 4, 3, 5],
};
const boxCorners = ["tl", "br", "tr", "bl", "tr"];
const mostBoxes = 5;

function relativeDate(value: string) {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

function counted(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function PersonName({ person }: { person: PublicPerson }) {
  return (
    <>
      <strong>
        {person.name}
        {person.isYou ? " (you)" : ""}
      </strong>
      {person.isModerator ? <span className="mod-badge">MOD</span> : null}
      {person.kind === "claimed" ? (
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

function LatestLine({ thread }: { thread: PublicThread }) {
  const reply = thread.latestReply;
  return (
    <p className="box-byline">
      <PersonName person={reply?.person ?? thread.author} />{" "}
      {reply ? "replied" : "opened it"}{" "}
      <time dateTime={reply?.createdAt ?? thread.createdAt}>
        {relativeDate(reply?.createdAt ?? thread.createdAt)}
      </time>
    </p>
  );
}

function Upvote({
  thread,
  onVote,
}: {
  thread: PublicThread;
  onVote: (thread: PublicThread) => void;
}) {
  if (thread.viewer.ownsThread) {
    return thread.upvoteCount ? (
      <span>{counted(thread.upvoteCount, "upvote", "upvotes")}</span>
    ) : null;
  }
  return (
    <button
      type="button"
      className="box-vote"
      aria-pressed={thread.viewer.hasUpvoted}
      aria-label={`Upvote “${thread.title}”, ${thread.upvoteCount} so far`}
      onClick={() => onVote(thread)}
    >
      <ArrowUpIcon />
      {thread.upvoteCount || "Upvote"}
    </button>
  );
}

function BoxFooter({
  thread,
  onVote,
}: {
  thread: PublicThread;
  onVote: (thread: PublicThread) => void;
}) {
  return (
    <div className="box-footer">
      <span>{thread.category}</span>
      {thread.isPinned ? <span>Pinned</span> : null}
      {thread.isLocked ? <span>Locked</span> : null}
      <span>
        {thread.replyCount
          ? counted(thread.replyCount, "reply", "replies")
          : "No replies yet"}
      </span>
      <Upvote thread={thread} onVote={onVote} />
    </div>
  );
}

const fallShapes = {
  wide: {
    viewBox: "0 0 1280 800",
    cx: 1058,
    cy: 578,
    r: 150,
    width: 56,
    path: "M992 130C992 10 1174 10 1174 130C1174 222 1086 206 1086 288C1086 384 1208 352 1208 470V578",
    end: -102,
    dot: -55,
    dotR: 24,
    seatR: 21,
    font: 18,
    mark: 100,
  },
  narrow: {
    viewBox: "0 0 390 560",
    cx: 260,
    cy: 390,
    r: 88,
    width: 34,
    path: "M268 130C268 66 354 66 354 130C354 178 306 172 306 214C306 262 348 246 348 306V390",
    end: -104,
    dot: -54,
    dotR: 14,
    seatR: 13,
    font: 12,
    mark: 60,
  },
};

/** The question mark after “Loopin” falls into the first box and becomes its loop. */
function FallingQuestion({
  shape,
  people,
  category,
  locked,
}: {
  shape: keyof typeof fallShapes;
  people: PublicPerson[];
  category: CommunityCategory | null;
  locked: boolean;
}) {
  const s = fallShapes[shape];
  const at = (degrees: number) => {
    const [x, y] = pointOnLoop(0, s.r, degrees);
    return [s.cx + x, s.cy + y];
  };
  const [endX, endY] = at(s.end);
  const [dotX, dotY] = at(s.dot);

  return (
    <svg
      className={`home-fall home-fall-${shape}`}
      viewBox={s.viewBox}
      aria-hidden="true"
    >
      <path
        d={`${s.path}A${s.r} ${s.r} 0 1 1 ${endX} ${endY}`}
        fill="none"
        stroke="var(--loop-blue)"
        strokeWidth={s.width}
        strokeLinecap="round"
      />
      {seatAngles(people.length, 26, 224, 56).map((angle, index) => {
        const person = people[index];
        const anonymous = person.kind === "anonymous";
        const [x, y] = at(angle);
        return (
          <g key={index} className={anonymous ? "fall-hollow" : "fall-filled"}>
            <circle cx={x} cy={y} r={s.seatR} />
            <text x={x} y={y + s.font * 0.35} textAnchor="middle" fontSize={s.font}>
              {anonymous
                ? String(person.aliasNumber ?? 0).padStart(2, "0")
                : person.name.slice(0, 1).toUpperCase()}
            </text>
          </g>
        );
      })}
      {locked ? null : (
        <circle className="open-seat" cx={dotX} cy={dotY} r={s.dotR} />
      )}
      {category ? (
        <CategoryMark
          category={category}
          className="loop-ring-mark"
          x={s.cx - s.mark / 2}
          y={s.cy - s.mark / 2}
          width={s.mark}
          height={s.mark}
        />
      ) : null}
    </svg>
  );
}

function LeadBox({
  thread,
  onVote,
}: {
  thread: PublicThread;
  onVote: (thread: PublicThread) => void;
}) {
  const href = `/threads/${thread.id}`;
  // A reply of a few words ("ik") says nothing out of context, so the opening post shows instead.
  const reply = thread.latestReply;
  const quote = reply && reply.excerpt.split(" ").length > 3 ? reply : null;
  return (
    <article className="lead-box">
      <div>
        <p className="box-category">
          <CategoryMark category={thread.category} />
          {thread.category}
          {thread.isPinned ? <span>Pinned</span> : null}
          {thread.isLocked ? <span>Locked</span> : null}
        </p>
        <h2>
          <Link href={href}>{thread.title}</Link>
        </h2>
      </div>
      {quote ? (
        <p className="lead-quote">
          <PersonName person={quote.person} />,{" "}
          <time dateTime={quote.createdAt}>{relativeDate(quote.createdAt)}</time>:{" "}
          {quote.excerpt}
        </p>
      ) : (
        <p className="lead-quote">{thread.excerpt}</p>
      )}
      <div className="box-footer">
        <Link
          href={thread.isLocked ? href : `${href}#reply`}
          className="button button-primary"
        >
          {thread.isLocked ? "Read the conversation" : "Take the open seat"}
        </Link>
        <span>{counted(thread.participantCount, "person", "people")}</span>
        <span>{counted(thread.replyCount, "reply", "replies")}</span>
        <Upvote thread={thread} onVote={onVote} />
      </div>
    </article>
  );
}

function ThreadBox({
  thread,
  corner,
  span,
  onVote,
}: {
  thread: PublicThread;
  corner: string;
  span: number;
  onVote: (thread: PublicThread) => void;
}) {
  const { tone } = getCategoryDefinition(thread.category);
  return (
    <article className={`thread-box tone-${tone} corner-${corner} span-${span}`}>
      <LoopRing
        people={thread.participants}
        total={thread.participantCount}
        category={thread.category}
        locked={thread.isLocked}
      />
      {thread.imageUrl ? (
        <Image
          className="box-image"
          src={thread.imageUrl}
          alt=""
          width={72}
          height={72}
        />
      ) : null}
      <h2>
        <Link href={`/threads/${thread.id}`}>{thread.title}</Link>
      </h2>
      <LatestLine thread={thread} />
      <BoxFooter thread={thread} onVote={onVote} />
    </article>
  );
}

function StartBox({ span }: { span: number }) {
  const [dotX, dotY] = pointOnLoop(60, 47, -50);
  return (
    <Link href="/start" className={`thread-box start-box corner-br span-${span}`}>
      <svg className="loop-ring" viewBox="0 0 120 120" aria-hidden="true">
        <path
          d={loopArc(60, 47, -6, 262)}
          fill="none"
          stroke="#fff"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <circle className="open-seat" cx={dotX} cy={dotY} r="11" />
      </svg>
      <span className="start-box-title">The next loop is yours</span>
      <span className="start-box-copy">
        Start without your name. If your thought resonates, you can claim it, or
        leave it anonymous.
      </span>
    </Link>
  );
}

export function CommunityHome({
  initialThreads,
  isAuthenticated,
  failed,
  initialLens = "active",
}: {
  initialThreads: PublicThread[];
  isAuthenticated: boolean;
  failed: boolean;
  initialLens?: CommunityLens;
}) {
  const router = useRouter();
  const [threads, setThreads] = useState(initialThreads);
  const [lens, setLens] = useState<CommunityLens>(initialLens);
  const [category, setCategory] = useState<CommunityCategory | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => setThreads(initialThreads), [initialThreads]);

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
    if (!isAuthenticated) {
      window.location.href = `/login?next=${encodeURIComponent("/")}`;
      return;
    }
    const wasUpvoted = thread.viewer.hasUpvoted;
    const apply = (hasUpvoted: boolean, upvoteCount: number) =>
      setThreads((current) =>
        current.map((item) =>
          item.id === thread.id
            ? { ...item, upvoteCount, viewer: { ...item.viewer, hasUpvoted } }
            : item,
        ),
      );

    apply(!wasUpvoted, Math.max(0, thread.upvoteCount + (wasUpvoted ? -1 : 1)));
    try {
      const result = await voteOnThread(thread.id, 1);
      apply(result.hasUpvoted, result.upvoteCount);
    } catch {
      apply(wasUpvoted, thread.upvoteCount);
    }
  };

  if (failed) return <ConnectionLost onRetry={() => router.refresh()} />;

  const [lead, ...others] = visibleThreads;
  const boxes = others.slice(0, mostBoxes);
  const rows = others.slice(mostBoxes);
  const spans = boxSpans[boxes.length + 1];
  const leadCategory = lead?.category ?? category;
  const tone = leadCategory ? getCategoryDefinition(leadCategory).tone : "else";
  const needsSignIn = lens === "following" && !isAuthenticated;

  return (
    <div className="boxes-page">
      <div className={`home-stage tone-${tone}`}>
        <h1>
          Have you <br />
          been <br className="narrow-break" />
          Loopin<span className="sr-only">?</span>
        </h1>
        {(["wide", "narrow"] as const).map((shape) => (
          <FallingQuestion
            key={shape}
            shape={shape}
            people={lead?.participants ?? []}
            category={leadCategory}
            locked={lead?.isLocked ?? false}
          />
        ))}

        <div className="home-lenses" role="group" aria-label="Conversation view">
          {lenses.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={lens === item.id}
              onClick={() => updateLens(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="home-categories" role="group" aria-label="Categories">
          {COMMUNITY_CATEGORIES.map((item) => (
            <button
              key={item.name}
              type="button"
              className={`tone-${item.tone}`}
              aria-pressed={category === item.name}
              title={item.description}
              onClick={() => setCategory(category === item.name ? null : item.name)}
            >
              <CategoryMark category={item.name} />
              {item.shortName}
            </button>
          ))}
        </div>

        {lead ? (
          <LeadBox thread={lead} onVote={handleVote} />
        ) : (
          <section className="lead-box">
            <h2>
              {needsSignIn ? "Sign in to find your loops" : "Every seat is open"}
            </h2>
            <p className="lead-quote">
              {needsSignIn
                ? "Following is personal, so we need to know who you are first."
                : lens === "following"
                  ? "You are not following anything here yet. Follow a conversation and it will wait for you in this view."
                  : lens === "unanswered" && threads.length
                    ? "Nothing here is waiting for a reply right now."
                    : `Nobody has started a conversation${
                        category ? ` in ${category}` : ""
                      } yet. Ask the thing you have been meaning to ask, with your name or without it.`}
            </p>
            <div className="box-footer">
              <Link
                href={
                  needsSignIn
                    ? `/login?next=${encodeURIComponent("/?view=following")}`
                    : "/start"
                }
                className="button button-primary"
              >
                {needsSignIn ? "Sign in" : "Start one"}
              </Link>
            </div>
          </section>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {counted(visibleThreads.length, "conversation", "conversations")}
      </p>

      <div className="box-grid">
        {boxes.map((thread, index) => (
          <ThreadBox
            key={thread.id}
            thread={thread}
            corner={boxCorners[index]}
            span={spans[index]}
            onVote={handleVote}
          />
        ))}
        <StartBox span={spans[boxes.length]} />
      </div>

      {rows.length ? (
        <section className="earlier" aria-labelledby="earlier-title">
          <h2 id="earlier-title">A little earlier</h2>
          {rows.map((thread) => (
            <article
              key={thread.id}
              className={`earlier-row tone-${getCategoryDefinition(thread.category).tone}`}
            >
              <LoopRing
                people={thread.participants}
                total={thread.participantCount}
                category={thread.category}
                locked={thread.isLocked}
              />
              <div>
                <h3>
                  <Link href={`/threads/${thread.id}`}>{thread.title}</Link>
                </h3>
                <LatestLine thread={thread} />
              </div>
              <BoxFooter thread={thread} onVote={handleVote} />
            </article>
          ))}
        </section>
      ) : null}
      {lead ? (
        <p className="quiet-end">
          You have reached the quiet end.
          {lens === "following" || lens === "unanswered" || category
            ? ""
            : " That is the whole community right now."}
        </p>
      ) : null}
    </div>
  );
}
