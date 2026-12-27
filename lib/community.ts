import "server-only";

import { cache } from "react";

import type {
  FoundPerson,
  FoundReply,
  MyActivity,
  PublicProfile,
  PublicThread,
} from "@/lib/community-types";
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

// These three need 202612270002_search_activity_profiles.sql.

export async function searchPublic(query: string) {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("search_public", { p_query: query });
  if (error || !data) {
    console.error("Unable to search", error);
    throw new Error("The search could not be completed.");
  }
  const found = data as {
    conversations: Array<{ id: string; excerpt: string }>;
    replies: FoundReply[];
    people: FoundPerson[];
  };
  return {
    ...found,
    replies: found.replies.map((reply) => ({
      ...reply,
      excerpt: plainExcerpt(reply.excerpt),
    })),
  };
}

export async function getMyActivity(): Promise<MyActivity> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_my_activity");
  const activity = data as MyActivity | null;
  if (error || !activity?.since) {
    console.error("Unable to load the member's activity", error ?? "old database function");
    throw new Error("Your activity could not be loaded.");
  }
  return {
    ...activity,
    conversations: activity.conversations.map((seat) => ({
      ...seat,
      latest: seat.latest && {
        ...seat.latest,
        excerpt: plainExcerpt(seat.latest.excerpt),
        answered: seat.latest.answered && plainExcerpt(seat.latest.answered),
      },
    })),
  };
}

export const getPublicProfile = cache(
  async (name: string): Promise<PublicProfile | null> => {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("get_public_profile", { p_name: name });
    if (error) {
      console.error("Unable to load the public profile", error);
      throw new Error("The profile could not be loaded.");
    }
    return data as PublicProfile | null;
  },
);
