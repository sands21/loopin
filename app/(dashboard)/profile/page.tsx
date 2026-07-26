"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import AvatarUpload from "@/app/components/ui/avatar-upload";
import { useUser } from "@/app/hooks/useUser";
import { supabase } from "@/lib/supabase/client";

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, isLoading } = useUser();
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name ?? "");
    setBio(profile.bio ?? "");
    setAvatarUrl(profile.avatar_url ?? null);
  }, [profile]);

  useEffect(() => {
    const name = displayName.trim();
    if (!name || name === profile?.display_name) {
      setAvailable(null);
      setChecking(false);
      return;
    }

    setChecking(true);
    const timeout = window.setTimeout(async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .eq("display_name", name)
        .maybeSingle();
      setAvailable(!data);
      setChecking(false);
    }, 450);
    return () => window.clearTimeout(timeout);
  }, [displayName, profile?.display_name]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || saving) return;
    const name = displayName.trim();

    if (name.length < 3 || !/^[a-zA-Z0-9_]+$/.test(name)) {
      setMessage("Use at least 3 letters, numbers, or underscores.");
      return;
    }
    if (available === false) {
      setMessage("That display name is already in use.");
      return;
    }

    setSaving(true);
    setMessage(null);
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      email: user.email!,
      display_name: name,
      bio: bio.trim() || null,
      avatar_url: avatarUrl,
    });
    setSaving(false);

    if (error) {
      setMessage("Your profile could not be saved.");
      return;
    }
    setMessage("Profile saved.");
    router.refresh();
  };

  if (isLoading) {
    return <main className="profile-page"><p className="profile-loading">Loading your profile…</p></main>;
  }

  if (!user) {
    router.replace("/login?next=/profile");
    return null;
  }

  return (
    <main className="profile-page">
      <div className="profile-heading">
        <p className="section-kicker">Your public self</p>
        <h1>Profile settings</h1>
        <p>Keep it human and lightweight. You can change this whenever you like.</p>
      </div>

      <form className="profile-form" onSubmit={save}>
        <AvatarUpload
          currentAvatarUrl={avatarUrl}
          onAvatarUpdate={setAvatarUrl}
          userName={displayName || user.email || "Member"}
        />

        <label>
          <span>Display name</span>
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="How people should know you"
            maxLength={32}
            required
          />
          <small>
            {checking
              ? "Checking…"
              : available === true
                ? "This name is available."
                : available === false
                  ? "This name is already in use."
                  : "Letters, numbers, and underscores."}
          </small>
        </label>

        <label>
          <span>Bio <em>optional</em></span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="A little context for the people you talk with"
            rows={5}
            maxLength={280}
          />
          <small>{bio.length}/280</small>
        </label>

        <label>
          <span>Email</span>
          <input value={user.email ?? ""} disabled />
          <small>Your sign-in email is not shown publicly.</small>
        </label>

        {message ? <p className="profile-message" role="status">{message}</p> : null}

        <div className="profile-actions">
          <button type="button" className="button" onClick={() => router.back()}>
            Cancel
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={saving || checking || available === false}
          >
            {saving ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </main>
  );
}
