import type { Metadata } from "next";

import { SearchView } from "@/app/components/community/SearchView";
import { getCommunityHomeData, searchPublic } from "@/lib/community";
import { plainExcerpt } from "@/lib/excerpt";

export const metadata: Metadata = {
  title: "Search",
};

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";

  const [{ threads, failed }, found] = await Promise.all([
    getCommunityHomeData(),
    query ? searchPublic(query) : null,
  ]);
  if (failed) throw new Error("The conversations could not be loaded.");

  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  return (
    <SearchView
      query={query}
      threads={threads}
      found={{
        threads: found
          ? found.conversations.flatMap(({ id, excerpt }) => {
              const thread = byId.get(id);
              return thread ? [{ ...thread, excerpt: plainExcerpt(excerpt) }] : [];
            })
          : threads,
        replies: found?.replies ?? [],
        people: found?.people ?? [],
      }}
    />
  );
}
