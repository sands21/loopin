"use client";

import {
  FormEvent,
  ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { StartLoop } from "@/app/components/community/StartLoop";
import { authMessage } from "@/lib/auth-message";
import { COMMUNITY_CATEGORIES } from "@/lib/community-categories";
import { loopArc, pointOnLoop, seatAngles } from "@/lib/loop-geometry";
import type { SignInOrigin } from "@/lib/sign-in-origin";
import { readDraft, type Draft } from "@/lib/start-draft";
import { supabase } from "@/lib/supabase/client";
import { getSiteUrl } from "@/lib/utils";

const problems = new Map([
  [
    "link",
    "That link did not sign you in. Links work once, and only in the browser that asked for them. If you just confirmed your email, sign in here.",
  ],
  [
    "provider",
    "Google or GitHub did not finish signing you in. Try again, or use your email.",
  ],
  [
    "reset",
    "That link no longer works. Links work once, and only in the browser that asked for them. Ask for a new one here.",
  ],
]);

function callbackUrl(next: string) {
  const url = new URL("/auth/callback", getSiteUrl());
  url.searchParams.set("next", next);
  return url.toString();
}

/** The loop they left. While they sign in it grows to reach the open seat. */
function SignLoop({
  conversation,
  arriving,
}: {
  conversation: SignInOrigin["conversation"];
  arriving: boolean;
}) {
  const seats = conversation?.seats ?? [];
  const angles = seatAngles(seats.length, 22, 230, 58);
  const [openX, openY] = pointOnLoop(50, 42, -47);
  const open = !conversation?.locked;
  const end = seats.length ? angles[seats.length - 1] + 16 : 262;
  return (
    <div
      className="voice-table sign-loop"
      data-arriving={arriving}
      {...(conversation
        ? {
            role: "img",
            "aria-label": `${conversation.people} ${
              conversation.people === 1 ? "person" : "people"
            } here${open ? ", one open seat" : ""}`,
          }
        : { "aria-hidden": true })}
    >
      <svg viewBox="0 0 400 400">
        {conversation ? (
          <circle className="loop-ring-free" cx="200" cy="200" r="168" />
        ) : null}
        <path d={loopArc(200, 168, 2, end)} />
        {open ? (
          <path
            className="sign-loop-reach"
            pathLength="1"
            d={loopArc(200, 168, -47, 2)}
          />
        ) : null}
      </svg>
      {seats.map((seat, index) => {
        const [x, y] = pointOnLoop(50, 42, angles[index]);
        return (
          <span
            key={index}
            className={`voice-seat voice-${seat.colour} ${
              seat.anonymous ? "anonymous" : ""
            }`}
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            {seat.label}
          </span>
        );
      })}
      {open ? (
        <span
          className="voice-seat voice-seat-open"
          style={{ left: `${openX}%`, top: `${openY}%` }}
        >
          <span>You</span>
        </span>
      ) : null}
      {conversation ? (
        <CategoryMark
          category={conversation.category}
          className="sign-loop-mark"
        />
      ) : null}
    </div>
  );
}

function SignScene({
  origin,
  arriving = false,
  children,
}: {
  origin: SignInOrigin;
  arriving?: boolean;
  children: ReactNode;
}) {
  const { conversation, next } = origin;
  const fromStart = /^\/start(?![^?#])/.test(next);
  const [draft, setDraft] = useState<Draft | null>(null);

  // Before paint, so arriving from Start does not flash the plain page first.
  useLayoutEffect(() => {
    const saved = fromStart ? readDraft() : null;
    if (saved?.title.trim() || saved?.content.trim()) setDraft(saved);
  }, [fromStart]);

  const category = COMMUNITY_CATEGORIES.find(
    (item) => item.name === draft?.category,
  );
  const tone = conversation?.tone ?? (draft ? (category?.tone ?? "none") : "else");
  const about = conversation ?? (draft ? { title: draft.title.trim() } : null);
  const label = conversation?.category ?? category?.name;

  return (
    <main className="boxes-page sign-page">
      <section className={`sign-head tone-${tone}`}>
        <Link
          href={conversation?.path ?? (fromStart ? "/start" : "/")}
          className="conversation-back"
        >
          {conversation
            ? "Back to the conversation"
            : draft
              ? "Back to the draft"
              : fromStart
                ? "Back to Start"
                : "Back to the community"}
        </Link>
        <h1>
          {conversation && !conversation.locked
            ? "Your seat is still open"
            : draft
              ? "Your draft is waiting"
              : "Have you been Loopin’?"}
        </h1>
        {about ? (
          <div className="sign-about">
            {label ? <p>{label}</p> : null}
            {about.title ? <strong>{about.title}</strong> : null}
          </div>
        ) : (
          <p className="sign-reason">
            Reading is open to everyone. An account is for joining in: reply,
            follow, upvote, or start something.
          </p>
        )}
        {draft ? (
          <StartLoop
            category={category?.name ?? null}
            seat={
              draft.entryMode
                ? draft.entryMode === "anonymous"
                  ? "01"
                  : "You"
                : null
            }
            anonymous={draft.entryMode === "anonymous"}
          />
        ) : (
          <SignLoop conversation={conversation} arriving={arriving} />
        )}
      </section>
      {children}
    </main>
  );
}

function PasswordField({
  value,
  onChange,
  label = "Password",
  isNew = false,
  wrong = false,
  aside,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  isNew?: boolean;
  wrong?: boolean;
  aside?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <div className="sign-label">
        <label htmlFor="password">{label}</label>
        {aside}
      </div>
      <div className="sign-password">
        <input
          id="password"
          type={shown ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
          minLength={isNew ? 6 : undefined}
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={wrong || undefined}
          aria-describedby={
            [isNew && "password-hint", wrong && "sign-error"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <button
          type="button"
          aria-controls="password"
          onClick={() => setShown((value) => !value)}
        >
          {shown ? "Hide" : "Show"}
          <span className="sr-only"> password</span>
        </button>
      </div>
      {isNew ? (
        <p id="password-hint" className="sign-hint">
          At least 6 characters.
        </p>
      ) : null}
    </>
  );
}

function SignError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p id="sign-error" className="sign-error" role="alert">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" />
        <path d="M12 6.5v7M12 17.3v.2" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

function SubmitBox({ busy, children }: { busy: boolean; children: string }) {
  const [openX, openY] = pointOnLoop(60, 47, -50);
  return (
    <button type="submit" className="start-open sign-submit" disabled={busy}>
      <strong>{children}</strong>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <path d={loopArc(60, 47, -6, 262)} />
        <circle className="open-seat" cx={openX} cy={openY} r="11" />
      </svg>
    </button>
  );
}

type Provider = "google" | "github";
type Problem = { text: string; password?: boolean } | null;

export function SignIn({
  mode,
  origin,
  problem,
}: {
  mode: "in" | "up";
  origin: SignInOrigin;
  problem?: string | string[];
}) {
  const router = useRouter();
  const { next } = origin;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [forgot, setForgot] = useState(problem === "reset");
  const [sent, setSent] = useState<"signup" | "recovery" | null>(null);
  const [sentAgain, setSentAgain] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | "done" | Provider | null>(null);
  const [error, setError] = useState<Problem>(null);
  const [notice, setNotice] = useState(problems.get(String(problem)));

  // The browser's Back button can bring this page back exactly as it was left.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  const show = (view: { forgot?: boolean; sent?: typeof sent }) => {
    setForgot(view.forgot ?? false);
    setSent(view.sent ?? null);
    setSentAgain(false);
    setBusy(null);
    setError(null);
    setNotice(undefined);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const fail = (authError: AuthError) => {
    setBusy(null);
    setError({
      text: authMessage(authError),
      password: ["invalid_credentials", "weak_password"].includes(
        authError.code ?? "",
      ),
    });
  };

  const sendReset = () =>
    supabase.auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl(
        `/reset-password?next=${encodeURIComponent(next)}`,
      ),
    });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy("email");
    setError(null);
    setNotice(undefined);

    if (forgot) {
      const { error: resetError } = await sendReset();
      if (resetError) fail(resetError);
      else show({ forgot: true, sent: "recovery" });
      return;
    }

    if (mode === "up") {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: callbackUrl(next) },
      });
      if (signUpError) return fail(signUpError);
      if (!data.session) return show({ sent: "signup" });
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError?.code === "email_not_confirmed") {
        return show({ sent: "signup" });
      }
      if (signInError) return fail(signInError);
    }

    setBusy("done");
    router.push(next);
    router.refresh();
  };

  const sendAgain = async () => {
    if (busy) return;
    setBusy("email");
    setError(null);
    setSentAgain(false);
    const { error: sendError } =
      sent === "recovery"
        ? await sendReset()
        : await supabase.auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: callbackUrl(next) },
          });
    setBusy(null);
    if (sendError) fail(sendError);
    else setSentAgain(true);
  };

  const continueWith = async (provider: Provider) => {
    setBusy(provider);
    setError(null);
    setNotice(undefined);
    const { error: providerError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl(next) },
    });
    if (providerError) fail(providerError);
  };

  const nextParam = `next=${encodeURIComponent(next)}`;
  const heading = (text: string) => (
    <h2 ref={headingRef} tabIndex={-1}>
      {text}
    </h2>
  );

  if (sent) {
    const toDraft = next.startsWith("/start");
    return (
      <SignScene origin={origin}>
        <section className="sign-form sign-sent">
          {heading("Check your email")}
          {sent === "recovery" ? (
            <p>
              If <b>{email}</b> has an account, a link to choose a new password is
              on its way. Open it in this browser.
            </p>
          ) : (
            <p>
              We sent a link to <b>{email}</b>. Open it in this browser
              {toDraft
                ? ", because your draft is only saved here. Then you are back in your draft, and it still waits for you to press open."
                : " to come straight back to where you were."}
            </p>
          )}
          <div className="sign-choices">
            <button type="button" disabled={busy !== null} onClick={sendAgain}>
              {busy ? "Sending…" : "Send it again"}
            </button>
            <button
              type="button"
              onClick={() => show({ forgot: sent === "recovery" })}
            >
              Use another email
            </button>
          </div>
          <p className="sign-again" role="status">
            {sentAgain ? "Sent again. It can take a minute, so check spam too." : ""}
          </p>
          <SignError>{error?.text}</SignError>
          <p className="sign-hint">
            {sent === "recovery"
              ? "Joined with Google or GitHub? You can skip this. "
              : "Already have an account with this email? Then no link will come. "}
            {mode === "in" ? (
              <button type="button" onClick={() => show({})}>
                Sign in instead
              </button>
            ) : (
              <Link href={`/login?${nextParam}`}>Sign in instead</Link>
            )}
          </p>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="loop-ring-free" cx="60" cy="60" r="47" />
            <circle
              className="open-seat"
              cx={pointOnLoop(60, 47, -46)[0]}
              cy={pointOnLoop(60, 47, -46)[1]}
              r="8.4"
            />
          </svg>
        </section>
      </SignScene>
    );
  }

  const joining = mode === "up";
  const arriving =
    busy !== null && !forgot && !(joining && busy === "email");

  return (
    <SignScene origin={origin} arriving={arriving}>
      <form
        className={`sign-side ${forgot ? "sign-side-short" : ""}`}
        onSubmit={submit}
      >
        <div className="sign-form">
          {heading(
            forgot
              ? "Get a new password"
              : joining
                ? "Create an account"
                : "Sign in",
          )}
          <p className="sign-switch">
            {forgot ? (
              <>
                Remembered it?{" "}
                <button type="button" onClick={() => show({})}>
                  Sign in
                </button>
              </>
            ) : joining ? (
              <>
                Been here before? <Link href={`/login?${nextParam}`}>Sign in</Link>
              </>
            ) : (
              <>
                New here?{" "}
                <Link href={`/register?${nextParam}`}>Create an account</Link>
              </>
            )}
          </p>
          <SignError>{notice}</SignError>

          {forgot ? (
            <p className="sign-or">
              We will email you a link to choose a new one.
            </p>
          ) : (
            <>
              <div
                className="sign-providers"
                role="group"
                aria-labelledby="sign-providers"
              >
                <p id="sign-providers">Continue with</p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => continueWith("google")}
                >
                  <GoogleMark />
                  {busy === "google" ? "Opening…" : "Google"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => continueWith("github")}
                >
                  <GitHubMark />
                  {busy === "github" ? "Opening…" : "GitHub"}
                </button>
              </div>
              <p className="sign-or">Or use your email</p>
            </>
          )}

          <div className="sign-label">
            <label htmlFor="email">Email</label>
          </div>
          {/* No name attributes: a submit before the page is ready must not put
              the password in the address bar. */}
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
            aria-describedby={joining ? "email-hint" : undefined}
          />
          {joining ? (
            <p id="email-hint" className="sign-hint">
              Only for signing in. Other people never see it.
            </p>
          ) : null}
          {forgot ? null : (
            <PasswordField
              value={password}
              onChange={setPassword}
              isNew={joining}
              wrong={error?.password}
              aside={
                joining ? null : (
                  <button type="button" onClick={() => show({ forgot: true })}>
                    Forgot it?
                  </button>
                )
              }
            />
          )}
          <SignError>{error?.text}</SignError>
        </div>
        <SubmitBox busy={busy !== null}>
          {busy === "done"
            ? "You are in"
            : busy === "email"
              ? forgot
                ? "Sending…"
                : joining
                  ? "Creating it…"
                  : "Signing in…"
              : forgot
                ? "Send the link"
                : joining
                  ? "Create account"
                  : "Sign in"}
        </SubmitBox>
        <p className="sr-only" role="status">
          {busy === "done" ? "You are in." : ""}
        </p>
      </form>
    </SignScene>
  );
}

export function NewPassword({
  origin,
  email,
}: {
  origin: SignInOrigin;
  email: string;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"saving" | "done" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy("saving");
    setError(null);
    const { error: saveError } = await supabase.auth.updateUser({ password });
    if (saveError) {
      setBusy(null);
      setError(authMessage(saveError));
      return;
    }
    // Whoever else knew the old password should not stay signed in with it.
    await supabase.auth.signOut({ scope: "others" });
    setBusy("done");
    router.push(origin.next);
    router.refresh();
  };

  return (
    <SignScene origin={origin} arriving={busy !== null}>
      <form className="sign-side sign-side-short" onSubmit={save}>
        <div className="sign-form">
          <h2>Choose a new password</h2>
          <p className="sign-account">
            For <b>{email}</b>
          </p>
          {/* Tells password managers which login to update. */}
          <input
            type="email"
            value={email}
            readOnly
            hidden
            autoComplete="username"
          />
          <PasswordField
            label="New password"
            value={password}
            onChange={setPassword}
            isNew
            wrong={Boolean(error)}
          />
          <SignError>{error}</SignError>
        </div>
        <SubmitBox busy={busy !== null}>
          {busy === "done"
            ? "Saved. You are in"
            : busy
              ? "Saving…"
              : "Save password"}
        </SubmitBox>
        <p className="sr-only" role="status">
          {busy === "done" ? "Password saved. You are in." : ""}
        </p>
      </form>
    </SignScene>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.7v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z"
      />
      <path
        fill="#34A853"
        d="M24 46c6 0 11-2 14.6-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.5 2.1-5.8 0-10.7-3.9-12.4-9.1H4.3v5.7C7.9 41.1 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.6 28.2c-.4-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2v-5.7H4.3C2.9 17.1 2 20.4 2 24s.9 6.9 2.3 9.9l7.3-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C35 4.2 30 2 24 2 15.4 2 7.9 6.9 4.3 14.1l7.3 5.7c1.7-5.2 6.6-9.1 12.4-9.1z"
      />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
      />
    </svg>
  );
}
