"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { LoopRing } from "@/app/components/community/LoopRing";
import { PersonDot } from "@/app/components/community/PersonDot";
import { PersonName } from "@/app/components/community/PersonName";
import { SeatLoop, type LoopSeat } from "@/app/components/community/SeatLoop";
import { StartBox } from "@/app/components/community/StartBox";
import { COMMUNITY_CATEGORIES, getCategoryDefinition } from "@/lib/community-categories";
import type {
  CommunityCategory,
  FoundPerson,
  FoundReply,
  PublicThread,
} from "@/lib/community-types";
import { authorInitial } from "@/lib/voices";
import { counted, relativeDate } from "@/lib/words";

const mostOnLens = 9;
/** The database stops here, so a full list may not be all of them. */
const mostFound = 100;

/** The page's address with one part changed. */
function withParam(name: "q" | "in", value: string) {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set(name, value);
  else params.delete(name);
  return params.size ? `/search?${params}` : "/search";
}

function found(count: number, one: string, many: string) {
  return count >= mostFound ? `The first ${count} ${many}` : counted(count, one, many);
}

function Marked({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  const pattern = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  return text
    .split(pattern)
    .map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part));
}

export function SearchView({
  query,
  threads,
  found: results,
}: {
  /** What the results below are for, which can be behind what is being typed. */
  query: string;
  threads: PublicThread[];
  found: { threads: PublicThread[]; replies: FoundReply[]; people: FoundPerson[] };
}) {
  const router = useRouter();
  const [text, setText] = useState(query);
  const only = useSearchParams().get("in");
  const category = COMMUNITY_CATEGORIES.find((item) => item.tone === only)?.name ?? null;
  const [pending, startTransition] = useTransition();
  const asked = useRef(query);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // The page can also change from outside, such as the Search tab or the back button.
  useEffect(() => {
    if (query === asked.current) return;
    asked.current = query;
    setText(query);
  }, [query]);

  const ask = (value: string, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const next = value.trim();
      if (next === asked.current) return;
      asked.current = next;
      startTransition(() =>
        router.replace(withParam("q", next), { scroll: false }),
      );
    }, delay);
  };

  // Everything is already here, so only the address changes.
  const pick = (next: CommunityCategory | null) =>
    window.history.replaceState(
      null,
      "",
      withParam("in", next ? getCategoryDefinition(next).tone : ""),
    );

  const inCategory = (item: { category: CommunityCategory }) =>
    !category || item.category === category;
  const conversations = results.threads.filter(inCategory);
  const replies = results.replies.filter(inCategory);
  const people = category ? [] : results.people;
  const total = conversations.length + replies.length + people.length;
  const everywhere =
    results.threads.length + results.replies.length + results.people.length;
  const state = !query && !category ? "blank" : total ? "found" : "none";
  const looking = pending || text.trim() !== query;

  const seats: LoopSeat[] =
    state === "blank"
      ? []
      : [
          ...conversations.map((thread) => ({
            key: thread.id,
            look: "tint" as const,
            category: thread.category,
          })),
          ...replies.map(({ id, person }) => ({
            key: id,
            look: person.kind === "anonymous" ? ("hollow" as const) : ("named" as const),
            text: authorInitial({
              ...person,
              isAnonymous: person.kind === "anonymous",
            }),
          })),
          ...people.map(({ name }, index) => ({
            key: `person-${index}`,
            look: "named" as const,
            text: name.slice(0, 1).toUpperCase(),
          })),
        ].slice(0, mostOnLens);

  return (
    <main className="boxes-page search-page" data-state={state}>
      <form
        className="search-glass"
        role="search"
        action="/search"
        onSubmit={(event) => {
          event.preventDefault();
          ask(text, 0);
        }}
      >
        <h1>Find a conversation</h1>
        <div className="search-handle">
          <label htmlFor="search-field" className="sr-only">
            Search conversations, replies and people
          </label>
          <input
            id="search-field"
            type="search"
            name="q"
            autoComplete="off"
            maxLength={100}
            placeholder="A word you remember"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              ask(event.target.value, event.target.value.trim() ? 250 : 0);
            }}
          />
        </div>
        <SeatLoop seats={seats} lens={state !== "none"}>
          <p className="search-count" role="status">
            <strong>{state === "blank" ? threads.length : total}</strong>{" "}
            {looking
              ? "looking…"
              : state === "blank"
                ? threads.length === 1
                  ? "conversation"
                  : "conversations"
                : "found"}
          </p>
        </SeatLoop>
        {state === "blank" ? null : (
          <>
            <div className="search-only" role="group" aria-label="Only one category">
              {COMMUNITY_CATEGORIES.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  className={`tone-${item.tone}`}
                  aria-pressed={category === item.name}
                  onClick={() => pick(category === item.name ? null : item.name)}
                >
                  <CategoryMark category={item.name} />
                  {item.name}
                </button>
              ))}
            </div>
            <label className="search-only-narrow">
              In
              <select
                value={category ?? ""}
                onChange={(event) =>
                  pick((event.target.value || null) as CommunityCategory | null)
                }
              >
                <option value="">every category</option>
                {COMMUNITY_CATEGORIES.map((item) => (
                  <option key={item.name}>{item.name}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </form>

      {state === "blank" ? (
        <section aria-labelledby="search-browse">
          <h2 id="search-browse">Or look through one category</h2>
          <div className="search-tiles">
            {COMMUNITY_CATEGORIES.map((item) => (
              <button
                key={item.name}
                type="button"
                className={`tone-${item.tone}`}
                onClick={() => pick(item.name)}
              >
                <CategoryMark category={item.name} />
                <span>
                  <strong>{item.name}</strong>
                  {counted(
                    threads.filter((thread) => thread.category === item.name).length,
                    "conversation",
                    "conversations",
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {state === "none" ? (
        <div className="search-none">
          <section>
            <h2>
              {query
                ? `Nobody has brought up “${query}”${category ? ` in ${category}` : ""}`
                : `Nothing in ${category} yet`}
            </h2>
            {category && everywhere ? (
              <p>
                {query
                  ? `There ${everywhere === 1 ? "is" : "are"} ${everywhere} elsewhere.`
                  : "The other categories have something."}{" "}
                <button type="button" onClick={() => pick(null)}>
                  {query ? "Look in every category" : "See every category"}
                </button>
              </p>
            ) : query ? (
              <p>
                That covers every conversation, every reply, and everyone who has
                spoken by name. A shorter word may still find something.
              </p>
            ) : null}
          </section>
          <StartBox
            title="Be the first"
            href={query ? `/start?title=${encodeURIComponent(query)}` : "/start"}
          >
            {query
              ? `Starts a conversation with “${query}” as the title. You can change it.`
              : "Start with your name or without it."}
          </StartBox>
        </div>
      ) : null}

      {state === "found" ? (
        <div className="search-results">
          {conversations.length ? (
            <section aria-labelledby="found-conversations">
              <h2 id="found-conversations">
                {found(conversations.length, "conversation", "conversations")}
              </h2>
              {conversations.map((thread, index) => (
                <article
                  key={thread.id}
                  className={`found-thread tone-${
                    getCategoryDefinition(thread.category).tone
                  } ${index % 2 ? "found-br" : "found-tr"}`}
                >
                  <LoopRing
                    people={thread.participants}
                    total={thread.participantCount}
                    category={thread.category}
                    locked={thread.isLocked}
                  />
                  <h3>
                    <Link href={`/threads/${thread.id}`}>
                      <Marked text={thread.title} query={query} />
                    </Link>
                  </h3>
                  <p>
                    <Marked text={thread.excerpt} query={query} />
                  </p>
                  <p className="box-byline">
                    <PersonName person={thread.author} /> opened it{" "}
                    {relativeDate(thread.createdAt)}.{" "}
                    {thread.replyCount
                      ? counted(thread.replyCount, "reply", "replies")
                      : "No replies yet"}
                  </p>
                </article>
              ))}
            </section>
          ) : null}

          {replies.length || people.length ? (
            <div>
              {replies.length ? (
                <section aria-labelledby="found-replies">
                  <h2 id="found-replies">{found(replies.length, "reply", "replies")}</h2>
                  {replies.map((reply) => (
                    <article
                      key={reply.id}
                      className={`found-reply tone-${
                        getCategoryDefinition(reply.category).tone
                      }`}
                    >
                      <PersonDot person={reply.person} />
                      <div>
                        <p className="box-byline">
                          <PersonName person={reply.person} />
                          {reply.replyingTo ? ` to ${reply.replyingTo}` : ""},{" "}
                          {relativeDate(reply.createdAt)}
                        </p>
                        <p className="found-words">
                          <Marked text={reply.excerpt} query={query} />
                        </p>
                        <p>
                          in{" "}
                          <Link href={`/threads/${reply.threadId}#post-${reply.id}`}>
                            {reply.threadTitle}
                          </Link>
                        </p>
                      </div>
                    </article>
                  ))}
                </section>
              ) : null}
              {people.length ? (
                <section aria-labelledby="found-people">
                  <h2 id="found-people">{found(people.length, "person", "people")}</h2>
                  {people.map((person, index) => (
                    <Link
                      key={index}
                      href={`/people/${encodeURIComponent(person.name)}`}
                      className="found-person"
                    >
                      <PersonDot
                        person={{ name: person.name, aliasNumber: null }}
                        avatarUrl={person.avatarUrl}
                      />
                      <span>
                        <strong>
                          <Marked text={person.name} query={query} />
                        </strong>
                        In{" "}
                        {counted(
                          person.conversationCount,
                          "conversation",
                          "conversations",
                        )}{" "}
                        by name
                      </span>
                    </Link>
                  ))}
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
