"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { LoopMark } from "@/app/components/brand/LoopMark";
import { supabase } from "@/lib/supabase/client";
import { getSiteUrl } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const nextDestination = () => {
    const next = new URLSearchParams(window.location.search).get("next");
    return next?.startsWith("/") ? next : "/";
  };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(
        signInError.message.includes("Email not confirmed")
          ? "Confirm your email first, then come back and sign in."
          : signInError.message,
      );
      setLoading(false);
      return;
    }

    setMessage("You are in. Returning to the conversation…");
    router.push(nextDestination());
    router.refresh();
  };

  const oauth = async (provider: "github" | "google") => {
    setLoading(true);
    setError("");
    const callbackUrl = new URL("/auth/callback", getSiteUrl());
    callbackUrl.searchParams.set("next", nextDestination());

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl.toString() },
    });
    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <LoopMark />
        <p className="section-kicker">Step back into the loop</p>
        <h1>Welcome back.</h1>
        <p>
          Reading stays public. Sign in when you want to reply, follow, vote, or
          open a conversation.
        </p>
        <div className="auth-loop-art" aria-hidden="true">
          <LoopMark />
        </div>
      </section>

      <section className="auth-panel" aria-labelledby="sign-in-title">
        <div>
          <h2 id="sign-in-title">Sign in</h2>
          <p>Continue with a provider or use your email.</p>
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

        <form className="auth-form" onSubmit={login}>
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
              placeholder="Your password"
              required
              autoComplete="current-password"
            />
          </label>
          <button className="button button-primary auth-submit" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="auth-switch">
          New around here? <Link href="/register">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
