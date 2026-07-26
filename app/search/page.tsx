import type { Metadata } from "next";
import Link from "next/link";
import {
  ChatBubbleOvalLeftIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { getCategoryDefinition } from "@/lib/community-categories";
import { getCommunityHomeData } from "@/lib/community";

export const metadata: Metadata = {
  title: "Search",
};

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ threads }, params] = await Promise.all([
    getCommunityHomeData(),
    searchParams,
  ]);
  const query = params.q?.trim() ?? "";
  const normalized = query.toLocaleLowerCase();
  const results = normalized
    ? threads.filter(
        (thread) =>
          thread.title.toLocaleLowerCase().includes(normalized) ||
          thread.excerpt.toLocaleLowerCase().includes(normalized) ||
          thread.category.toLocaleLowerCase().includes(normalized),
      )
    : [];

  return (
    <main className="search-page">
      <div className="search-heading">
        <p className="section-kicker">Find a loop</p>
        <h1>Search conversations</h1>
        <p>Look through public threads by title, context, or category.</p>
      </div>

      <form action="/search" className="search-page-form" role="search">
        <MagnifyingGlassIcon />
        <label htmlFor="search-query" className="sr-only">
          Search conversations
        </label>
        <input
          id="search-query"
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Try “design”, “work”, or “games”"
          autoFocus
        />
        <button className="button button-primary" type="submit">
          Search
        </button>
      </form>

      {query ? (
        <section className="search-results" aria-labelledby="search-results-title">
          <div className="search-results-heading">
            <h2 id="search-results-title">
              {results.length} {results.length === 1 ? "result" : "results"}
            </h2>
            <p>
              for <strong>“{query}”</strong>
            </p>
          </div>

          {results.length ? (
            <div className="search-result-list">
              {results.map((thread) => {
                const category = getCategoryDefinition(thread.category);
                return (
                  <Link href={`/threads/${thread.id}`} key={thread.id}>
                    <span
                      className={`category-mark category-mark-small tone-${category.tone}`}
                    >
                      <CategoryMark category={thread.category} />
                    </span>
                    <div>
                      <span>{thread.category}</span>
                      <h3>{thread.title}</h3>
                      <p>{thread.excerpt}</p>
                    </div>
                    <span className="search-reply-count">
                      <ChatBubbleOvalLeftIcon />
                      {thread.replyCount}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="search-zero">
              <MagnifyingGlassIcon />
              <div>
                <h3>No conversation matched that</h3>
                <p>
                  Try a broader word, browse the community, or open the missing
                  conversation yourself.
                </p>
              </div>
              <Link href="/start" className="button button-soft">
                Start it
              </Link>
            </div>
          )}
        </section>
      ) : (
        <div className="search-invitation">
          <CategoryMark category="Everything Else" />
          <p>
            Search is intentionally small: it looks through real conversations,
            not padded recommendations.
          </p>
        </div>
      )}
    </main>
  );
}
