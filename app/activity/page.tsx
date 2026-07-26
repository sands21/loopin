import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoopMark } from "@/app/components/brand/LoopMark";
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

  const { data: threads } = await supabase
    .from("threads")
    .select("id,title,created_at,post_count")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(12);

  return (
    <main className="activity-page">
      <div className="activity-heading">
        <p className="section-kicker">Your corner</p>
        <h1>Activity</h1>
        <p>A compact view of the conversations you have opened.</p>
      </div>

      {threads?.length ? (
        <div className="activity-list">
          {threads.map((thread) => (
            <Link href={`/threads/${thread.id}`} key={thread.id}>
              <div>
                <strong>{thread.title}</strong>
                <span>
                  {thread.post_count ?? 0}{" "}
                  {(thread.post_count ?? 0) === 1 ? "reply" : "replies"}
                </span>
              </div>
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-board">
          <LoopMark />
          <div>
            <h2>Nothing to report yet</h2>
            <p>Open a conversation and its replies will have somewhere to land.</p>
          </div>
          <Link href="/start" className="button button-soft">
            Start one
          </Link>
        </div>
      )}
    </main>
  );
}
