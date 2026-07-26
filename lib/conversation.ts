import "server-only";

import { notFound } from "next/navigation";

import { normalizeCommunityCategory } from "@/lib/community-categories";
import type {
  PublicConversation,
  PublicConversationPost,
} from "@/lib/community-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string | null;
};

type PostRow = {
  id: string;
  content: string;
  user_id: string;
  parent_id: string | null;
  image_url: string | null;
  is_anonymous: boolean | null;
  is_solution: boolean | null;
  created_at: string;
  upvotes: number | null;
  vote_score: number | null;
};

export async function getConversation(id: string): Promise<PublicConversation> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: publicPayload, error: publicPayloadError } = await supabase.rpc(
    "get_public_conversation",
    { p_thread_id: id },
  );

  if (!publicPayloadError && publicPayload && typeof publicPayload === "object") {
    return publicPayload as unknown as PublicConversation;
  }

  // Keep local development working until the versioned privacy migration is
  // applied. Once the function exists, any other RPC failure fails closed.
  if (publicPayloadError && publicPayloadError.code !== "PGRST202") {
    console.error(
      "Unable to load the safe public conversation projection",
      publicPayloadError,
    );
    notFound();
  }

  const [{ data: thread, error }, { data: postData }] = await Promise.all([
    supabase
      .from("threads")
      .select(
        "id,title,content,user_id,image_url,is_anonymous,created_at,last_post_at,category,is_pinned,is_locked,post_count,upvotes,vote_score,follow_count",
      )
      .eq("id", id)
      .single(),
    supabase
      .from("posts")
      .select(
        "id,content,user_id,parent_id,image_url,is_anonymous,is_solution,created_at,upvotes,vote_score",
      )
      .eq("thread_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (error || !thread) notFound();

  const posts = (postData ?? []) as PostRow[];
  const authorIds = [
    ...new Set([thread.user_id, ...posts.map((post) => post.user_id)]),
  ];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id,display_name,avatar_url,role")
    .in("id", authorIds);
  const profileMap = new Map(
    ((profiles ?? []) as Profile[]).map((profile) => [profile.id, profile]),
  );

  const currentProfile = user ? profileMap.get(user.id) : null;
  let currentRole = currentProfile?.role?.toLowerCase();
  if (user && !currentProfile) {
    const { data: viewerProfile } = await supabase
      .from("profiles")
      .select("id,display_name,avatar_url,role")
      .eq("id", user.id)
      .single();
    if (viewerProfile) {
      profileMap.set(viewerProfile.id, viewerProfile as Profile);
      currentRole = viewerProfile.role?.toLowerCase();
    }
  }

  const threadUpvoted = new Set<string>();
  const postUpvoted = new Set<string>();
  let isFollowing = false;

  if (user) {
    const [{ data: votes }, { data: follow }] = await Promise.all([
      supabase
        .from("votes")
        .select("thread_id,post_id")
        .eq("user_id", user.id)
        .eq("vote_type", 1),
      supabase
        .from("thread_follows")
        .select("id")
        .eq("thread_id", id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    for (const vote of votes ?? []) {
      if (vote.thread_id) threadUpvoted.add(vote.thread_id);
      if (vote.post_id) postUpvoted.add(vote.post_id);
    }
    isFollowing = Boolean(follow);
  }

  const aliasByUserId = new Map<string, string>();
  let aliasCount = 0;
  const anonymousName = (userId: string) => {
    const existing = aliasByUserId.get(userId);
    if (existing) return existing;
    aliasCount += 1;
    const alias = `Anonymous ${String(aliasCount).padStart(2, "0")}`;
    aliasByUserId.set(userId, alias);
    return alias;
  };

  const authorFor = (userId: string, isAnonymous: boolean) => {
    const profile = profileMap.get(userId);
    const role = profile?.role?.toLowerCase();
    return {
      name: isAnonymous
        ? anonymousName(userId)
        : profile?.display_name?.trim() || "Member",
      avatarUrl: isAnonymous ? null : profile?.avatar_url ?? null,
      isAnonymous,
      isModerator:
        !isAnonymous && (role === "moderator" || role === "admin"),
    };
  };

  const threadAuthor = authorFor(thread.user_id, Boolean(thread.is_anonymous));
  const publicPosts = posts.map<PublicConversationPost>((post) => ({
    id: post.id,
    content: post.content,
    imageUrl: post.image_url,
    parentId: post.parent_id,
    createdAt: post.created_at,
    upvoteCount: Math.max(0, post.upvotes ?? post.vote_score ?? 0),
    isSolution: Boolean(post.is_solution),
    author: authorFor(post.user_id, Boolean(post.is_anonymous)),
    viewer: {
      ownsPost: Boolean(user && post.user_id === user.id),
      hasUpvoted: postUpvoted.has(post.id),
    },
  }));

  return {
    thread: {
      id: thread.id,
      title: thread.title,
      content: thread.content,
      excerpt: thread.content.slice(0, 220),
      category: normalizeCommunityCategory(thread.category),
      createdAt: thread.created_at,
      lastPostAt: thread.last_post_at,
      imageUrl: thread.image_url,
      isPinned: Boolean(thread.is_pinned),
      isLocked: Boolean(thread.is_locked),
      replyCount: publicPosts.length,
      upvoteCount: Math.max(0, thread.upvotes ?? thread.vote_score ?? 0),
      followCount: Math.max(0, thread.follow_count ?? 0),
      author: threadAuthor,
      viewer: {
        ownsThread: Boolean(user && thread.user_id === user.id),
        hasUpvoted: threadUpvoted.has(thread.id),
        isFollowing,
      },
    },
    posts: publicPosts,
    viewer: {
      isAuthenticated: Boolean(user),
      displayName: user
        ? profileMap.get(user.id)?.display_name?.trim() || "Member"
        : null,
      canModerate: currentRole === "moderator" || currentRole === "admin",
    },
  };
}
