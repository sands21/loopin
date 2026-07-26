import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoopMark } from "@/app/components/brand/LoopMark";
import type { ClaimableIdentity } from "@/lib/community-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type ActivityConversation = {
  id: string;
  title: string;
  createdAt: string;
  replyCount: number;
};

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

  const { data: activityPayload } = await supabase.rpc("get_my_activity");
  const activity =
    activityPayload && typeof activityPayload === "object"
      ? (activityPayload as {
          claimable?: ClaimableIdentity[];
          conversations?: ActivityConversation[];
        })
      : {};
  const claimable = activity.claimable ?? [];
  const conversations = activity.conversations ?? [];

  return (
    <main className="activity-page">
      <div className="activity-heading">
        <p className="section-kicker">Your corner</p>
        <h1>Activity</h1>
        <p>A compact view of the conversations you have opened.</p>
      </div>

      {claimable.length ? (
        <section className="claimable-activity" aria-labelledby="claimable-heading">
          <div className="claimable-activity-heading">
            <div>
              <p className="section-kicker">A thought resonated</p>
              <h2 id="claimable-heading">Ready to claim</h2>
            </div>
            <span>{claimable.length}</span>
          </div>
          <div className="claimable-activity-list">
            {claimable.map((identity) => (
              <Link
                href={`/threads/${identity.threadId}`}
                key={identity.threadId}
              >
                <span className="claimable-identity-mark">
                  {String(identity.aliasNumber).padStart(2, "0")}
                </span>
                <div>
                  <strong>
                    Anonymous {String(identity.aliasNumber).padStart(2, "0")} can
                    now be claimed
                  </strong>
                  <span>
                    Someone upvoted your contribution in “{identity.title}”.
                  </span>
                </div>
                <span aria-hidden="true">Review →</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {conversations.length ? (
        <section className="activity-conversations" aria-labelledby="your-conversations">
          <h2 id="your-conversations">Your conversations</h2>
          <div className="activity-list">
            {conversations.map((thread) => (
              <Link href={`/threads/${thread.id}`} key={thread.id}>
                <div>
                  <strong>{thread.title}</strong>
                  <span>
                    {thread.replyCount}{" "}
                    {thread.replyCount === 1 ? "reply" : "replies"}
                  </span>
                </div>
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <div className="empty-board">
          <LoopMark />
          <div>
            <h2>You have not opened a conversation yet</h2>
            <p>You can still join existing conversations—or start one of your own.</p>
          </div>
          <Link href="/start" className="button button-soft">
            Start one
          </Link>
        </div>
      )}
    </main>
  );
}
