import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer">
      <p>
        <span>Loopin</span>
        <span aria-hidden="true">·</span>
        A small place for conversations that can take their time.
      </p>
      <nav aria-label="Footer">
        <Link href="/search">Search</Link>
        <Link href="/start">Start a conversation</Link>
      </nav>
    </footer>
  );
}
