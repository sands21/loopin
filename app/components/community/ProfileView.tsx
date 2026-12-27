import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

import { LoopRing } from "@/app/components/community/LoopRing";
import { PersonDot } from "@/app/components/community/PersonDot";
import { SeatLoop, type LoopSeat } from "@/app/components/community/SeatLoop";
import { getCategoryDefinition } from "@/lib/community-categories";
import type {
  ConversationSeat,
  MySeat,
  PublicProfile,
  PublicThread,
} from "@/lib/community-types";
import { mostSeats } from "@/lib/voices";
import { counted, relativeDate } from "@/lib/words";

type Seated<T> = { seat: T; thread: PublicThread };

export function seatThreads<T extends ConversationSeat>(
  seats: T[],
  threads: PublicThread[],
): Seated<T>[] {
  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  return seats.flatMap((seat) => {
    const thread = byId.get(seat.id);
    return thread ? [{ seat, thread }] : [];
  });
}

export function ProfilePicture({
  name,
  avatarUrl,
}: {
  name: string;
  avatarUrl: string | null;
}) {
  return (
    <span className="profile-picture" aria-hidden="true">
      {avatarUrl ? (
        <Image src={avatarUrl} alt="" width={416} height={416} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

/**
 * The top of a profile. Pass anonymous seats only on the member's own page: a gap or a
 * count on a public page would say how many there are.
 */
export function ProfileHead({
  person,
  named,
  anonymous = [],
  note,
  children,
}: {
  person: Pick<PublicProfile, "name" | "avatarUrl" | "bio" | "joinedAt" | "isModerator">;
  named: Seated<ConversationSeat>[];
  anonymous?: Seated<MySeat>[];
  note?: string;
  children?: ReactNode;
}) {
  const seats: LoopSeat[] = [
    ...named.map(({ thread }) => ({
      key: thread.id,
      look: "named" as const,
      category: thread.category,
    })),
    ...anonymous.map(({ seat }) => ({
      key: seat.id,
      look: "hollow" as const,
      text: String(seat.aliasNumber ?? 0).padStart(2, "0"),
    })),
  ].slice(0, mostSeats);
  return (
    <section className="profile-head tone-else">
      <div className="profile-words">
        {/* Long names get smaller type instead of breaking in the middle. */}
        <h1 style={{ "--letters": Math.max(8, person.name.length) } as CSSProperties}>
          {person.name}
          {person.isModerator ? <span className="mod-badge">MOD</span> : null}
        </h1>
        {person.bio ? <p className="profile-bio">{person.bio}</p> : null}
        {note ? <p>{note}</p> : null}
        <p className="profile-joined">
          Joined{" "}
          {new Intl.DateTimeFormat("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(person.joinedAt))}
        </p>
      </div>
      {children ? <div className="activity-actions">{children}</div> : null}
      <SeatLoop
        seats={seats}
        label={`In ${counted(named.length, "conversation", "conversations")} by name${
          anonymous.length ? ` and ${anonymous.length} anonymously` : ""
        }`}
      >
        <ProfilePicture name={person.name} avatarUrl={person.avatarUrl} />
      </SeatLoop>
    </section>
  );
}

export function NamedConversations({
  name,
  seated,
  isYou = false,
}: {
  name: string;
  seated: Seated<ConversationSeat>[];
  isYou?: boolean;
}) {
  return (
    <section className="profile-named" aria-labelledby="profile-named">
      <h2 id="profile-named">{isYou ? "Everyone can see" : "Conversations"}</h2>
      {seated.length ? (
        <div>
          {seated.map(({ seat, thread }) => (
            <article
              key={thread.id}
              className={`named-box tone-${getCategoryDefinition(thread.category).tone}`}
            >
              <LoopRing
                people={thread.participants}
                total={thread.participantCount}
                category={thread.category}
                locked={thread.isLocked}
              />
              <div>
                <h3>
                  <Link href={`/threads/${thread.id}`}>{thread.title}</Link>
                </h3>
                <p>
                  {isYou ? "You" : name} {seat.relation === "opened" ? "opened it" : "joined"}{" "}
                  {relativeDate(seat.joinedAt)}.{" "}
                  {thread.replyCount
                    ? counted(thread.replyCount, "reply", "replies")
                    : "No replies yet"}
                </p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="profile-empty">
          {isYou
            ? "Nothing yet. Conversations you join by name show up here."
            : `${name} has not joined a conversation by name yet.`}
        </p>
      )}
    </section>
  );
}

export function AnonymousConversations({ seated }: { seated: Seated<MySeat>[] }) {
  return (
    <section aria-labelledby="profile-anonymous">
      <h2 id="profile-anonymous">Only you can see</h2>
      <div>
        {seated.map(({ seat, thread }) => (
          <article
            key={thread.id}
            className={`hidden-box tone-${getCategoryDefinition(thread.category).tone}`}
          >
            <PersonDot person={{ name: "", aliasNumber: seat.aliasNumber }} />
            <div>
              <h3>
                <Link href={`/threads/${thread.id}`}>{thread.title}</Link>
              </h3>
              <p>
                You are Anonymous {String(seat.aliasNumber).padStart(2, "0")}.{" "}
                {seat.claimable
                  ? "Someone upvoted you, so you can put your name to it."
                  : "You can claim it after its first upvote."}
              </p>
              {seat.claimable ? (
                <Link
                  href={`/threads/${thread.id}#claim-ready-title`}
                  className="button button-primary"
                >
                  Review claim
                </Link>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
