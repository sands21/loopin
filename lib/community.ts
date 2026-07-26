import "server-only";

import type { PublicThread } from "@/lib/community-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getCommunityHomeData(): Promise<{
  threads: PublicThread[];
  isAuthenticated: boolean;
}> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase.rpc("get_public_community");

  if (error || !data || typeof data !== "object") {
    console.error("Unable to load the safe public community projection", error);
    return { threads: [], isAuthenticated: Boolean(user) };
  }

  const payload = data as { threads?: PublicThread[] };
  return {
    threads: Array.isArray(payload.threads) ? payload.threads : [],
    isAuthenticated: Boolean(user),
  };
}
