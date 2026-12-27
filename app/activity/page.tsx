import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { ActivityView } from "@/app/components/community/ActivityView";
import { getCommunityHomeData, getMyActivity } from "@/lib/community";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Activity",
};

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/activity");

  const [activity, { threads, failed }, requestHeaders] = await Promise.all([
    getMyActivity(),
    getCommunityHomeData(),
    headers(),
  ]);
  if (failed) throw new Error("The conversations could not be loaded.");

  return (
    <ActivityView
      activity={activity}
      threads={threads}
      // Vercel's guess, so "Since Thursday" is usually right before the page wakes up.
      timeZone={requestHeaders.get("x-vercel-ip-timezone") ?? "UTC"}
    />
  );
}
