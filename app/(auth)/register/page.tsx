"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { LoopMark } from "@/app/components/brand/LoopMark";
import { safeNextPath } from "@/lib/safe-next-path";
import { supabase } from "@/lib/supabase/client";
import { getSiteUrl } from "@/lib/utils";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const next = safeNextPath(useSearchParams().get("next"));

  const callbackUrl = () => {
    const url = new URL("/auth/callback", getSiteUrl());
    url.searchParams.set("next", next);
    return url.toString();
  };

  const register = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const { error: signUpError, data } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: callbackUrl() },
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (data.session) {
      window.location.href = next;
      return;
    }

    setMessage("Check your inbox for the confirmation link. Your draft will still be here.");
    setLoading(false);
  };

  const oauth = async (provider: "github" | "google") => {
    setLoading(true);
    setError("");
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl() },
    });
    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-intro auth-intro-lilac">
        <LoopMark />
        <p className="section-kicker">Join the community</p>
        <h1>Bring a thought. Leave with more.</h1>
        <p>
          An account is only for participating. Everything people share remains
          open to read.
        </p>
        <div className="auth-loop-art" aria-hidden="true">
          <LoopMark />
        </div>
      </section>

      <section className="auth-panel" aria-labelledby="register-title">
        <div>
          <h2 id="register-title">Create an account</h2>
          <p>It takes a minute. You can shape your public profile later.</p>
        </div>

        {error ? <p className="auth-message auth-error" role="alert">{error}</p> : null}
        {message ? <p className="auth-message auth-success" role="status">{message}</p> : null}

        <div className="provider-buttons">
          <button type="button" disabled={loading} onClick={() => oauth("github")}>
            <span>GH</span>
            Continue with GitHub
          </button>
          <button type="button" disabled={loading} onClick={() => oauth("google")}>
            <span className="google-mark">G</span>
            Continue with Google
          </button>
        </div>

        <div className="auth-divider"><span>or use email</span></div>

        <form className="auth-form" onSubmit={register}>
          <label>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </label>
          <label>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 6 characters"
              minLength={6}
              required
              autoComplete="new-password"
            />
          </label>
          <button className="button button-primary auth-submit" type="submit" disabled={loading}>
            {loading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          Already a member? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link>
        </p>
      </section>
    </main>
  );
}
