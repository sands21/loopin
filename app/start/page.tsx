import type { Metadata } from "next";

import { StartConversation } from "@/app/components/community/StartConversation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Start a conversation",
};

export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string | string[] }>;
}) {
  const { title } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("display_name,avatar_url")
        .eq("id", user.id)
        .single()
    : { data: null };

  return (
    <StartConversation
      userId={user?.id ?? null}
      displayName={user ? profile?.display_name?.trim() || "Member" : null}
      avatarUrl={profile?.avatar_url ?? null}
      suggestedTitle={typeof title === "string" ? title.trim() : ""}
    />
  );
}
