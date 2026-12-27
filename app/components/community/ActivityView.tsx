"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpIcon } from "@heroicons/react/24/outline";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { LoopRing } from "@/app/components/community/LoopRing";
import { PersonDot } from "@/app/components/community/PersonDot";
import { PersonName } from "@/app/components/community/PersonName";
import { SeatLoop } from "@/app/components/community/SeatLoop";
import { StartBox } from "@/app/components/community/StartBox";
import { getCategoryDefinition } from "@/lib/community-categories";
import type {
  ClaimableIdentity,
  MyActivity,
  MySeat,
  PublicPerson,
  PublicThread,
} from "@/lib/community-types";
import { loopArc, pointOnLoop } from "@/lib/loop-geometry";
import { sinceLabel } from "@/lib/since-label";
import { supabase } from "@/lib/supabase/client";
import { voteOnPost } from "@/lib/utils";
import { authorInitial } from "@/lib/voices";
import { counted, relativeDate } from "@/lib/words";

type Moved = {
  seat: MySeat & { latest: NonNullable<MySeat["latest"]> };
  thread: PublicThread;
};

const mostBoxes = 6;

function twoDigits(alias: number | null) {
  return String(alias ?? 0).padStart(2, "0");
}

/** How the member is in this conversation, for example "You replied here". */
function standing({ aliasNumber, relation }: MySeat) {
  if (aliasNumber !== null) return `You are Anonymous ${twoDigits(aliasNumber)} here`;
  if (relation === "opened") return "You opened it";
  return relation === "replied" ? "You replied here" : "You follow this";
}

function toneOf(thread: PublicThread) {
  return `tone-${getCategoryDefinition(thread.category).tone}`;
}

function ReplyVote({ seat }: { seat: Moved["seat"] }) {
  const { id, person } = seat.latest;
  const [vote, setVote] = useState({
    hasUpvoted: seat.latest.hasUpvoted,
    upvoteCount: seat.latest.upvoteCount,
  });
  const toggle = async () => {
    const before = vote;
    setVote({
      hasUpvoted: !before.hasUpvoted,
      upvoteCount: Math.max(0, before.upvoteCount + (before.hasUpvoted ? -1 : 1)),
    });
    try {
      setVote(await voteOnPost(id, 1));
    } catch {
      setVote(before);
    }
  };
  return (
    <button
      type="button"
      className="box-vote"
      aria-pressed={vote.hasUpvoted}
      aria-label={`Upvote ${person.name}’s reply, ${vote.upvoteCount} so far`}
      onClick={toggle}
    >
      <ArrowUpIcon />
      {vote.upvoteCount || "Upvote"}
    </button>
  );
}

/** Someone answered the member: their words, the reply, and who is in the loop. */
function ReplyBox({ seat, thread, span }: Moved & { span: number }) {
  const { latest } = seat;
  const you: Pick<PublicPerson, "name" | "aliasNumber"> = thread.participants.find(
    (person) => person.isYou,
  ) ?? { name: "You", aliasNumber: seat.aliasNumber };
  const path = `/threads/${thread.id}`;
  return (
    <article className={`reply-box span-${span} ${toneOf(thread)}`}>
      <p className="activity-label">{latest.person.name} replied to you</p>
      <h2>
        <Link href={`${path}#post-${latest.id}`}>{thread.title}</Link>
      </h2>
      <div className="reply-exchange">
        <div>
          <PersonDot person={you} />
          <p>
            <span className="sr-only">You said: </span>
            {latest.answered}
          </p>
        </div>
        <div>
          <PersonDot person={latest.person} />
          <p>
            <span className="sr-only">{latest.person.name} said: </span>
            {latest.excerpt}
          </p>
        </div>
      </div>
      <div className="activity-actions">
        <Link
          className="button button-primary"
          href={
            thread.isLocked ? `${path}#post-${latest.id}` : `${path}?answer=${latest.id}`
          }
        >
          {thread.isLocked ? "Read it" : `Answer ${latest.person.name}`}
        </Link>
        <span>{relativeDate(latest.createdAt)}</span>
        {seat.newCount > 1 ? <span>{seat.newCount} new</span> : null}
        <ReplyVote seat={seat} />
      </div>
      <SeatLoop
        label={`${counted(thread.participantCount, "person", "people")} here. New from ${seat.spoke.join(", ")}.`}
        seats={thread.participants.map((person, index) => ({
          key: String(index),
          look: person.isYou || person.kind === "anonymous" ? "hollow" : "named",
          text: person.isYou
            ? "You"
            : authorInitial({ ...person, isAnonymous: person.kind === "anonymous" }),
          dimmed: !person.isYou && !seat.spoke.includes(person.name),
        }))}
        open={!thread.isLocked}
      >
        <CategoryMark category={thread.category} />
      </SeatLoop>
    </article>
  );
}

function ClaimBox({ claimable, span }: { claimable: ClaimableIdentity[]; span: number }) {
  const [first, ...others] = claimable;
  const [seatX, seatY] = pointOnLoop(60, 47, 134);
  const [openX, openY] = pointOnLoop(60, 47, -46);
  const path = (identity: ClaimableIdentity) =>
    `/threads/${identity.threadId}#claim-ready-title`;
  return (
    <section className={`claim-ready span-${span}`}>
      <h2>Someone backed Anonymous {twoDigits(first.aliasNumber)}</h2>
      <p>
        That is you, in “{first.title}”{/[.?!…]$/.test(first.title) ? "" : "."}{" "}
        {first.contributionCount === 1
          ? "Put your name to what you wrote, or leave it as it is."
          : `Put your name to ${
              first.contributionCount === 2 ? "both" : `all ${first.contributionCount}`
            } things you wrote there, or leave them as they are.`}
      </p>
      <Link href={path(first)} className="button">
        Review claim
      </Link>
      {others.length ? (
        <ul>
          {others.map((identity) => (
            <li key={identity.threadId}>
              <Link href={path(identity)}>
                Also Anonymous {twoDigits(identity.aliasNumber)}, in “{identity.title}”
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <svg className="loop-ring" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="loop-ring-free" cx="60" cy="60" r="47" />
        <path className="loop-ring-track" d={loopArc(60, 47, 104, 164)} />
        <circle className="claim-seat" cx={seatX} cy={seatY} r="10" />
        <text x={seatX} y={seatY + 3.6} textAnchor="middle">
          {twoDigits(first.aliasNumber)}
        </text>
        <circle className="open-seat" cx={openX} cy={openY} r="8.4" />
      </svg>
    </section>
  );
}

function MovedBox({ seat, thread, span, corner }: Moved & { span: number; corner: string }) {
  const { latest } = seat;
  return (
    <article className={`thread-box corner-${corner} span-${span} ${toneOf(thread)}`}>
      <LoopRing
        people={thread.participants}
        total={thread.participantCount}
        category={thread.category}
        locked={thread.isLocked}
        lit={seat.spoke}
      />
      {seat.newToYou ? (
        <p className="activity-label">{latest.person.name} replied to you</p>
      ) : null}
      <h2>
        <Link href={`/threads/${thread.id}#post-${latest.id}`}>{thread.title}</Link>
      </h2>
      <p className="moved-words">
        <PersonName person={latest.person} />, {relativeDate(latest.createdAt)}:{" "}
        {latest.excerpt}
      </p>
      <p className="activity-facts">
        <span>{seat.newCount} new</span>
        <span>{standing(seat)}</span>
      </p>
    </article>
  );
}

function QuietRow({ seat, thread }: { seat: MySeat; thread: PublicThread }) {
  const opened = relativeDate(thread.createdAt);
  return (
    <article className={`earlier-row ${toneOf(thread)}`}>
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
        <p className="box-byline">
          {standing(seat)}.{" "}
          {seat.latest
            ? `${seat.newCount} new, last from ${seat.latest.person.name}.`
            : thread.latestReply
              ? `Last reply ${relativeDate(thread.latestReply.createdAt)}.`
              : `Opened ${opened}.`}
        </p>
      </div>
      <p className="activity-facts">
        {thread.replyCount
          ? counted(thread.replyCount, "reply", "replies")
          : "No replies yet"}
      </p>
    </article>
  );
}

function forYou(newToYou: number, newCount: number) {
  if (!newToYou) return "";
  if (newToYou === newCount) {
    return newCount === 1 ? " It is for you." : " All of them are for you.";
  }
  return newToYou === 1 ? " One is for you." : ` ${newToYou} are for you.`;
}

/** Spans out of 12 for boxes in pairs, wide and narrow swapping sides. */
function pairedSpan(index: number, count: number) {
  if (index === count - 1 && index % 2 === 0) return 12;
  return [5, 7, 7, 5][index % 4];
}

export function ActivityView({
  activity,
  threads,
  timeZone: guessedZone,
}: {
  activity: MyActivity;
  threads: PublicThread[];
  timeZone: string;
}) {
  const { claimable, conversations, since, isFirstVisit, readAt } = activity;
  const [timeZone, setTimeZone] = useState(guessedZone);

  useEffect(() => {
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);
  useEffect(() => {
    // Done here, not while rendering, so a link the browser fetches early never counts.
    supabase.rpc("mark_activity_seen", { p_read_at: readAt }).then(({ error }) => {
      if (error) console.error("This visit was not saved", error);
    });
  }, [readAt]);

  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  const seats = conversations.flatMap((seat) => {
    const thread = byId.get(seat.id);
    return thread ? [{ seat, thread }] : [];
  });
  const moved = seats
    .filter((item): item is Moved => item.seat.latest !== null)
    .sort(
      (a, b) =>
        Number(b.seat.newToYou > 0) - Number(a.seat.newToYou > 0) ||
        +new Date(b.seat.latest.createdAt) - +new Date(a.seat.latest.createdAt),
    );
  const still = seats
    .filter(({ seat }) => !seat.latest)
    .sort(
      (a, b) =>
        +new Date(b.thread.lastPostAt ?? b.thread.createdAt) -
        +new Date(a.thread.lastPostAt ?? a.thread.createdAt),
    );
  const lead = moved[0]?.seat.newToYou ? moved[0] : null;
  const rest = lead ? moved.slice(1) : moved;
  const boxes = rest.slice(0, mostBoxes);
  const rows = [...rest.slice(mostBoxes), ...still];
  // Beside the lead box when there is one, otherwise the first of the pairs.
  const claimInPairs = claimable.length > 0 && !lead ? 1 : 0;
  const pairs = boxes.length + claimInPairs;

  const newCount = moved.reduce((sum, { seat }) => sum + seat.newCount, 0);
  const newToYou = moved.reduce((sum, { seat }) => sum + seat.newToYou, 0);
  const label = sinceLabel(since, readAt, timeZone);
  const mine = new Set(conversations.map((seat) => seat.id));
  const unanswered = moved.length
    ? undefined
    : threads
        .filter((item) => !item.replyCount && !item.isLocked && !mine.has(item.id))
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];

  return (
    <main className="boxes-page activity-page">
      <header className="activity-head">
        <h1>
          {!seats.length
            ? "Your seat is still open"
            : moved.length
              ? isFirstVisit
                ? "This past week"
                : `Since ${label}`
              : isFirstVisit
                ? "A quiet week"
                : `Quiet since ${label}`}
        </h1>
        <p>
          {!seats.length
            ? "Replies show up here once you join or follow a conversation."
            : moved.length
              ? `${counted(newCount, "new reply", "new replies")} in ${counted(
                  moved.length,
                  "conversation",
                  "conversations",
                )}.${forYou(newToYou, newCount)} The bright seats are the people who spoke.`
              : `No new replies in ${
                  seats.length === 1
                    ? "the conversation"
                    : `the ${seats.length} conversations`
                } you are in or follow.`}
        </p>
      </header>

      {lead || pairs ? (
        <div className="box-grid activity-grid">
          {lead ? <ReplyBox {...lead} span={claimable.length ? 8 : 12} /> : null}
          {claimable.length ? (
            <ClaimBox claimable={claimable} span={lead ? 4 : pairedSpan(0, pairs)} />
          ) : null}
          {boxes.map((item, index) => {
            const span = pairedSpan(index + claimInPairs, pairs);
            return (
              <MovedBox
                key={item.thread.id}
                {...item}
                span={span}
                corner={span === 12 ? "tr" : index % 2 ? "br" : "tl"}
              />
            );
          })}
        </div>
      ) : null}

      {rows.length ? (
        <section className="earlier" aria-labelledby="activity-rows">
          <h2 id="activity-rows" className={moved.length ? undefined : "sr-only"}>
            {moved.length && rest.length <= mostBoxes
              ? "Nothing new in these"
              : "Your other conversations"}
          </h2>
          {rows.map((item) => (
            <QuietRow key={item.thread.id} {...item} />
          ))}
        </section>
      ) : null}

      {moved.length ? null : (
        <div className="box-grid activity-quiet">
          {unanswered ? (
            <article className={`thread-box corner-tr span-7 ${toneOf(unanswered)}`}>
              <LoopRing
                people={unanswered.participants}
                total={unanswered.participantCount}
                category={unanswered.category}
              />
              <p className="activity-label">Nobody has answered this one yet</p>
              <h2>
                <Link href={`/threads/${unanswered.id}`}>{unanswered.title}</Link>
              </h2>
              <p className="moved-words">
                <PersonName person={unanswered.author} />: {unanswered.excerpt}
              </p>
              <div className="activity-actions">
                <Link
                  className="button button-primary"
                  href={`/threads/${unanswered.id}#reply`}
                >
                  Take the open seat
                </Link>
              </div>
            </article>
          ) : null}
          <StartBox
            className={unanswered ? "span-5" : "span-12"}
            title="The next loop is yours"
          >
            Start with your name or without it.
          </StartBox>
        </div>
      )}
    </main>
  );
}
