import "server-only";

import { notFound } from "next/navigation";

import type { PublicConversation } from "@/lib/community-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getConversation(id: string): Promise<PublicConversation> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_public_conversation", {
    p_thread_id: id,
  });

  if (error) {
    console.error("Unable to load the safe public conversation projection", error);
    notFound();
  }

  if (!data || typeof data !== "object") notFound();
  return data as PublicConversation;
}
