"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { ProfilePicture } from "@/app/components/community/ProfileView";
import { SeatLoop } from "@/app/components/community/SeatLoop";
import { loopArc, pointOnLoop } from "@/lib/loop-geometry";
import { supabase } from "@/lib/supabase/client";

const BIO_LIMIT = 280;

export function ProfileEditor({
  profile,
  named,
  anonymous,
}: {
  profile: {
    userId: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
    bio: string | null;
  };
  /** How many conversations the member is in by name, and anonymously. */
  named: number;
  anonymous: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [typedName, setTypedName] = useState(profile.name ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  // The answer belongs to one name, so an older answer never counts for a newer one.
  const [checked, setChecked] = useState<{ name: string; taken: boolean } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = typedName.trim();
  const isSame = name === profile.name;
  const rule = isSame
    ? null
    : name.length < 3
      ? "Use at least 3 characters."
      : /^[a-zA-Z0-9_]+$/.test(name)
        ? null
        : "Only letters, numbers and underscores.";

  const isTaken = async (wanted: string) => {
    const { data, error: lookupError } = await supabase
      .from("profiles")
      .select("id")
      // An underscore means "any letter" here unless it is escaped.
      .ilike("display_name", wanted.replace(/_/g, "\\_"))
      .neq("id", profile.userId)
      .limit(1);
    if (lookupError) throw lookupError;
    return data.length > 0;
  };

  useEffect(() => {
    if (isSame || rule) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      const taken = await isTaken(name).catch(() => null);
      if (current && taken !== null) setChecked({ name, taken });
    }, 350);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, isSame, rule]);

  const answer = checked?.name === name ? checked : null;
  const problem = rule ?? (answer?.taken && !isSame ? "Someone already uses this name." : null);
  const showProblem = problem !== null && typedName !== "";

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Choose a picture under 5 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `avatars/${profile.userId}/${crypto.randomUUID()}-${safeName}`;
    const bucket = supabase.storage.from("uploads");
    const { error: uploadError } = await bucket.upload(path, file);
    if (uploadError) setError("That picture did not upload. Try it again.");
    else setAvatarUrl(bucket.getPublicUrl(path).data.publicUrl);
    setUploading(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || uploading) return;
    if (problem) {
      document.getElementById("profile-name")?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (!isSame && (await isTaken(name))) {
        setChecked({ name, taken: true });
        setSaving(false);
        document.getElementById("profile-name")?.focus();
        return;
      }
      const { error: saveError } = await supabase.from("profiles").upsert({
        id: profile.userId,
        email: profile.email,
        display_name: name,
        bio: bio.trim() || null,
        avatar_url: avatarUrl,
      });
      if (saveError) throw saveError;
      // A full load, because the top bar shows the name too.
      window.location.assign("/profile");
    } catch (saveError) {
      console.error("Unable to save the profile", saveError);
      setError("That did not save. What you wrote is still here, so try again.");
      setSaving(false);
    }
  };

  return (
    <main className="boxes-page profile-page">
      <form onSubmit={save} noValidate>
        <section className="profile-head profile-edit tone-else">
          <Link href="/profile" className="conversation-back">
            Leave without saving
          </Link>
          <h1 className="sr-only">Edit your profile</h1>
          <div className="profile-words">
            <label htmlFor="profile-name">Name</label>
            <input
              id="profile-name"
              className="profile-name-field"
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              maxLength={32}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={showProblem}
              aria-describedby="profile-name-hint"
              disabled={saving}
            />
            <p
              id="profile-name-hint"
              className={showProblem ? "profile-hint profile-problem" : "profile-hint"}
              role="status"
            >
              {typedName === ""
                ? "Letters, numbers and underscores."
                : (problem ??
                  (isSame
                    ? "This is your name now."
                    : answer
                      ? "This name is free."
                      : "Checking…"))}
            </p>
            <label htmlFor="profile-bio">
              About you <span>(optional)</span>
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={BIO_LIMIT}
              aria-describedby="profile-bio-hint"
              disabled={saving}
            />
            <p id="profile-bio-hint" className="profile-hint">
              {bio.length} of {BIO_LIMIT}
            </p>
          </div>
          <SeatLoop seats={[]} lens>
            <ProfilePicture name={name || "?"} avatarUrl={avatarUrl} />
            <div className="profile-picture-actions">
              <button
                type="button"
                disabled={uploading || saving}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? "Uploading…" : avatarUrl ? "Change" : "Add a picture"}
              </button>
              {avatarUrl && !uploading ? (
                <button type="button" disabled={saving} onClick={() => setAvatarUrl(null)}>
                  Remove
                </button>
              ) : null}
            </div>
          </SeatLoop>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            aria-label="Your picture"
            hidden
            onChange={upload}
          />
        </section>

        <div className="profile-columns profile-save">
          <section className="profile-changes" aria-labelledby="profile-changes">
            <h2 id="profile-changes">What this changes</h2>
            <p>
              {isSame || !name || problem ? (
                <>
                  Your picture and the line about you show on your public profile, and
                  your picture wherever you use your name.
                </>
              ) : named ? (
                <>
                  {named === 1
                    ? "Your conversation by name"
                    : `Your ${named} conversations by name`}{" "}
                  will say <strong>{name}</strong>, including the old replies.
                  {profile.name ? " Links to your old profile stop working." : ""}
                </>
              ) : (
                <>
                  People will see <strong>{name}</strong> wherever you use your name.
                </>
              )}
            </p>
            {anonymous ? (
              <p>
                {anonymous === 1
                  ? "The one where you are anonymous stays exactly as it is."
                  : `The ${anonymous} where you are anonymous stay exactly as they are.`}
              </p>
            ) : null}
            {error ? (
              <p className="start-error" role="alert">
                {error}
              </p>
            ) : null}
          </section>
          <button type="submit" className="start-open" disabled={saving || uploading}>
            <strong>{saving ? "Saving…" : "Save"}</strong>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <path d={loopArc(60, 47, -6, 262)} />
              <circle
                className="open-seat"
                cx={pointOnLoop(60, 47, -50)[0]}
                cy={pointOnLoop(60, 47, -50)[1]}
                r="11"
              />
            </svg>
          </button>
        </div>
      </form>
    </main>
  );
}
