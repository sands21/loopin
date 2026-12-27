import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";

import type { PublicConversation } from "@/lib/community-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const getConversation = cache(async (id: string): Promise<PublicConversation> => {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_public_conversation", {
    p_thread_id: id,
  });

  // 22P02: the address is not a valid conversation id.
  if (error?.code === "22P02") notFound();
  if (error) {
    console.error("Unable to load the safe public conversation projection", error);
    throw new Error("The conversation could not be loaded.");
  }

  if (!data || typeof data !== "object") notFound();
  return data as PublicConversation;
});
