import "server-only";

import type { PublicThread } from "@/lib/community-types";
import { plainExcerpt } from "@/lib/excerpt";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getCommunityHomeData(): Promise<{
  threads: PublicThread[];
  isAuthenticated: boolean;
  failed: boolean;
}> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase.rpc("get_public_community");

  if (error || !data || typeof data !== "object") {
    console.error("Unable to load the safe public community projection", error);
    return { threads: [], isAuthenticated: Boolean(user), failed: true };
  }

  const payload = data as { threads?: PublicThread[] };
  const threads = Array.isArray(payload.threads) ? payload.threads : [];
  return {
    // shortcut: until 202612270001_community_participants.sql is applied, only the
    // opener is known; drop these defaults once every environment has it.
    threads: threads.map((thread) => ({
      ...thread,
      excerpt: plainExcerpt(thread.excerpt),
      participants: thread.participants ?? [thread.author],
      participantCount: thread.participantCount ?? 1,
      latestReply: thread.latestReply
        ? {
            ...thread.latestReply,
            excerpt: plainExcerpt(thread.latestReply.excerpt),
          }
        : null,
    })),
    isAuthenticated: Boolean(user),
    failed: false,
  };
}
