/** Where to go after signing in. Anything that would leave Loopin becomes the home page. */
export function safeNextPath(next: string | null) {
  if (!next?.startsWith("/")) return "/";
  try {
    // Resolve it as a browser would: "//site", "/\site" and "/<tab>/site" all leave the origin.
    const base = "http://loopin.invalid";
    const { origin, pathname, search, hash } = new URL(next, base);
    if (origin !== base || pathname.startsWith("//")) return "/";
    return pathname + search + hash;
  } catch {
    return "/";
  }
}
