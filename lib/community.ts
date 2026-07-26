import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { normalizeCommunityCategory } from "@/lib/community-categories";
import type { PublicThread } from "@/lib/community-types";

type ThreadRow = {
  id: string;
  title: string;
  content: string | null;
  user_id: string;
  image_url: string | null;
  is_anonymous: boolean | null;
  created_at: string;
  last_post_at: string | null;
  category: string | null;
  is_pinned: boolean | null;
  is_locked: boolean | null;
  post_count: number | null;
  upvotes: number | null;
  vote_score: number | null;
};

type PublicProfile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string | null;
};

function cleanExcerpt(content: string | null) {
  const plainText = (content ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!plainText) return "This conversation is waiting for its first thought.";
  return plainText.length > 220 ? `${plainText.slice(0, 217).trim()}…` : plainText;
}

export async function getCommunityHomeData(): Promise<{
  threads: PublicThread[];
  isAuthenticated: boolean;
}> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: publicPayload, error: publicPayloadError } = await supabase.rpc(
    "get_public_community",
  );

  if (!publicPayloadError && publicPayload && typeof publicPayload === "object") {
    const payload = publicPayload as unknown as { threads?: PublicThread[] };
    return {
      threads: Array.isArray(payload.threads) ? payload.threads : [],
      isAuthenticated: Boolean(user),
    };
  }

  // Keep local development working until the versioned privacy migration is
  // applied. Once the function exists, any other RPC failure fails closed.
  if (publicPayloadError && publicPayloadError.code !== "PGRST202") {
    console.error("Unable to load the safe public community projection", publicPayloadError);
    return { threads: [], isAuthenticated: Boolean(user) };
  }

  const { data, error } = await supabase
    .from("threads")
    .select(
      "id,title,content,user_id,image_url,is_anonymous,created_at,last_post_at,category,is_pinned,is_locked,post_count,upvotes,vote_score",
    )
    .order("is_pinned", { ascending: false })
    .order("last_post_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error || !data) {
    console.error("Unable to load community threads", error);
    return { threads: [], isAuthenticated: Boolean(user) };
  }

  const rows = data as ThreadRow[];
  const authorIds = [...new Set(rows.map((thread) => thread.user_id))];
  const profileMap = new Map<string, PublicProfile>();
  const replyCountByThread = new Map<string, number>();

  const [{ data: profiles }, { data: replies }] = await Promise.all([
    authorIds.length
      ? supabase
          .from("profiles")
          .select("id,display_name,avatar_url,role")
          .in("id", authorIds)
      : Promise.resolve({ data: [] }),
    rows.length
      ? supabase.from("posts").select("thread_id").in(
          "thread_id",
          rows.map((thread) => thread.id),
        )
      : Promise.resolve({ data: [] }),
  ]);

  for (const profile of (profiles ?? []) as PublicProfile[]) {
    profileMap.set(profile.id, profile);
  }
  for (const reply of replies ?? []) {
    replyCountByThread.set(
      reply.thread_id,
      (replyCountByThread.get(reply.thread_id) ?? 0) + 1,
    );
  }

  const upvotedIds = new Set<string>();
  const followedIds = new Set<string>();

  if (user) {
    const [{ data: votes }, { data: follows }] = await Promise.all([
      supabase
        .from("votes")
        .select("thread_id")
        .eq("user_id", user.id)
        .eq("vote_type", 1)
        .not("thread_id", "is", null),
      supabase.from("thread_follows").select("thread_id").eq("user_id", user.id),
    ]);

    for (const vote of votes ?? []) {
      if (vote.thread_id) upvotedIds.add(vote.thread_id);
    }
    for (const follow of follows ?? []) {
      if (follow.thread_id) followedIds.add(follow.thread_id);
    }
  }

  const threads = rows.map<PublicThread>((thread) => {
    const profile = profileMap.get(thread.user_id);
    const isAnonymous = Boolean(thread.is_anonymous);
    const role = profile?.role?.toLowerCase();

    return {
      id: thread.id,
      title: thread.title,
      excerpt: cleanExcerpt(thread.content),
      category: normalizeCommunityCategory(thread.category),
      createdAt: thread.created_at,
      lastPostAt: thread.last_post_at,
      imageUrl: thread.image_url,
      isPinned: Boolean(thread.is_pinned),
      isLocked: Boolean(thread.is_locked),
      replyCount: replyCountByThread.get(thread.id) ?? Math.max(0, thread.post_count ?? 0),
      upvoteCount: Math.max(0, thread.upvotes ?? thread.vote_score ?? 0),
      author: {
        name: isAnonymous ? "Anonymous 01" : profile?.display_name?.trim() || "Member",
        avatarUrl: isAnonymous ? null : profile?.avatar_url ?? null,
        isAnonymous,
        isModerator: !isAnonymous && (role === "moderator" || role === "admin"),
      },
      viewer: {
        ownsThread: Boolean(user && user.id === thread.user_id),
        hasUpvoted: upvotedIds.has(thread.id),
        isFollowing: followedIds.has(thread.id),
      },
    };
  });

  return { threads, isAuthenticated: Boolean(user) };
}
