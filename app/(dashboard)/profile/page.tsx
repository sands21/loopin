import type { Metadata } from "next";
import Link from "next/link";

import {
  AnonymousConversations,
  NamedConversations,
  ProfileHead,
  seatThreads,
} from "@/app/components/community/ProfileView";
import { SignOut } from "@/app/components/community/SignOut";
import { getCommunityHomeData, getMyActivity } from "@/lib/community";
import { getMyProfile } from "@/lib/my-profile";

export const metadata: Metadata = {
  title: "You",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const profile = await getMyProfile("/profile");
  const [{ conversations }, { threads, failed }] = await Promise.all([
    getMyActivity(),
    getCommunityHomeData(),
  ]);
  if (failed) throw new Error("The conversations could not be loaded.");

  const seated = seatThreads(
    conversations
      .filter((seat) => seat.relation !== "following")
      .sort((a, b) => +new Date(b.joinedAt) - +new Date(a.joinedAt)),
    threads,
  );
  const named = seated.filter(({ seat }) => seat.aliasNumber === null);
  const anonymous = seated.filter(({ seat }) => seat.aliasNumber !== null);
  const name = profile.name ?? "Member";

  return (
    <main className="boxes-page profile-page">
      <ProfileHead
        person={{ ...profile, name }}
        named={named}
        anonymous={anonymous}
        note={profile.name ? undefined : "People see “Member” until you pick a name."}
      >
        <Link href="/profile/edit" className="button">
          {profile.name ? "Edit" : "Pick a name"}
        </Link>
        {profile.name ? (
          <Link href={`/people/${encodeURIComponent(profile.name)}`} className="button">
            See it as others do
          </Link>
        ) : null}
      </ProfileHead>

      {anonymous.length ? (
        <p className="profile-key">
          <span>
            <span className="person-dot" aria-hidden="true" />
            Where you used your name
          </span>
          <span>
            <span className="person-dot anonymous" aria-hidden="true" />
            Where you did not. Only you see these.
          </span>
        </p>
      ) : null}

      <div className={`profile-columns ${anonymous.length ? "" : "profile-public"}`}>
        <NamedConversations name={name} seated={named} isYou />
        {anonymous.length ? <AnonymousConversations seated={anonymous} /> : null}
      </div>

      <section className="profile-account" aria-labelledby="profile-account">
        <h2 id="profile-account">Your account</h2>
        <dl>
          <div>
            <dt>Email</dt>
            <dd>
              {profile.email} <span>Only for signing in. Nobody else sees it.</span>
            </dd>
          </div>
          <div>
            <dt>Password</dt>
            <dd>
              <Link href="/reset-password?next=/profile">Change it</Link>
            </dd>
          </div>
          <div>
            <dt>This device</dt>
            <dd>
              <SignOut />
            </dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
