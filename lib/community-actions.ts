"use client";

import type { IdentityEntryMode } from "@/lib/community-types";
import { supabase } from "@/lib/supabase/client";

type VoteResult = {
  hasUpvoted: boolean;
  upvoteCount: number;
};

function rpcError(error: { message?: string } | null, fallback: string) {
  return new Error(error?.message || fallback);
}

export async function createConversation(input: {
  title: string;
  content: string;
  category: string;
  imageUrl: string | null;
  entryMode: IdentityEntryMode;
}) {
  const { data, error } = await supabase.rpc("create_conversation", {
    p_title: input.title,
    p_content: input.content,
    p_category: input.category,
    p_image_url: input.imageUrl,
    p_entry_mode: input.entryMode,
  });

  if (error || typeof data !== "string") {
    throw rpcError(error, "The conversation could not be opened.");
  }

  return data;
}

export async function createReply(input: {
  threadId: string;
  parentId: string | null;
  content: string;
  imageUrl: string | null;
  entryMode: IdentityEntryMode | null;
}) {
  const { data, error } = await supabase.rpc("create_reply", {
    p_thread_id: input.threadId,
    p_parent_id: input.parentId,
    p_content: input.content,
    p_image_url: input.imageUrl,
    p_entry_mode: input.entryMode,
  });

  if (error || typeof data !== "string") {
    throw rpcError(error, "The reply could not be posted.");
  }

  return data;
}

export async function toggleContributionUpvote(
  targetType: "thread" | "post",
  targetId: string,
) {
  const { data, error } = await supabase.rpc("toggle_contribution_upvote", {
    p_target_type: targetType,
    p_target_id: targetId,
  });

  if (error || !data || typeof data !== "object") {
    throw rpcError(error, "The upvote could not be saved.");
  }

  const result = data as VoteResult;
  return {
    hasUpvoted: Boolean(result.hasUpvoted),
    upvoteCount: Math.max(0, Number(result.upvoteCount) || 0),
  };
}

export async function claimConversationIdentity(threadId: string) {
  const { data, error } = await supabase.rpc("claim_conversation_identity", {
    p_thread_id: threadId,
  });

  if (error || !data || typeof data !== "object") {
    throw rpcError(error, "This identity could not be claimed.");
  }

  return data as {
    state: "claimed";
    claimedAt: string;
    displayName: string;
    contributionCount: number;
  };
}
