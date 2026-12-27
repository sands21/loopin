import "server-only";

import { redirect } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";

/** The signed-in member's own profile row, or the sign-in page. */
export async function getMyProfile(path: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${path}`);

  const { data, error } = await supabase
    .from("profiles")
    .select("display_name,avatar_url,bio,created_at,role")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    console.error("Unable to load the member's profile", error);
    throw new Error("Your profile could not be loaded.");
  }
  return {
    userId: user.id,
    email: user.email ?? "",
    name: data?.display_name?.trim() || null,
    avatarUrl: data?.avatar_url ?? null,
    bio: data?.bio?.trim() || null,
    joinedAt: data?.created_at ?? user.created_at,
    isModerator: ["moderator", "admin"].includes(data?.role ?? ""),
  };
}
