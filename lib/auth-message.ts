import type { AuthError } from "@supabase/supabase-js";

/** Supabase's sign-in errors in Loopin's words. */
export function authMessage({ code, name, message }: AuthError) {
  if (name === "AuthRetryableFetchError") {
    return "We could not reach Loopin. Check your connection and try again.";
  }
  switch (code) {
    case "invalid_credentials":
      return "That email and password do not match. If you joined with Google or GitHub, use that button.";
    case "user_already_exists":
    case "email_exists":
      return "There is already an account with that email. Sign in instead.";
    case "same_password":
      return "That is already your password. Choose a different one.";
    case "over_email_send_rate_limit":
      return "We just sent one. Wait a minute before asking for another.";
    case "over_request_rate_limit":
      return "Too many tries. Wait a few minutes, then try again.";
    default:
      return message;
  }
}
