"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BellIcon,
  HomeIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";

import { LoopMark } from "@/app/components/brand/LoopMark";
import { useUser } from "@/app/hooks/useUser";

function displayInitials(value: string) {
  return value
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, isLoading } = useUser();
  const [query, setQuery] = useState("");

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  const name = profile?.display_name || user?.email?.split("@")[0] || "Member";
  const startHref = "/start";

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="site-brand" aria-label="Loopin community home">
            <LoopMark className="site-brand-mark" />
            <span>Loopin</span>
          </Link>

          <form className="header-search" role="search" onSubmit={submitSearch}>
            <label htmlFor="global-search" className="sr-only">
              Search Loopin
            </label>
            <MagnifyingGlassIcon aria-hidden="true" />
            <input
              id="global-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search conversations"
            />
          </form>

          <nav className="header-actions" aria-label="Primary navigation">
            {user ? (
              <Link
                href="/activity"
                className="header-icon-button"
                aria-label="Activity"
              >
                <BellIcon />
              </Link>
            ) : (
              <Link href="/login" className="header-text-link">
                Sign in
              </Link>
            )}
            <Link href={startHref} className="button button-primary header-start">
              Start
            </Link>
            {isLoading ? (
              <span className="header-avatar header-avatar-loading" aria-hidden="true" />
            ) : user ? (
              <Link href="/profile" className="header-avatar" aria-label={`Open ${name}'s profile`}>
                {displayInitials(name)}
              </Link>
            ) : null}
          </nav>
        </div>
      </header>

      <nav
        className={`mobile-bottom-nav ${user ? "mobile-nav-member" : "mobile-nav-guest"}`}
        aria-label="Mobile navigation"
      >
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
          <HomeIcon />
          <span>Community</span>
        </Link>
        <Link
          href="/search"
          aria-current={pathname === "/search" ? "page" : undefined}
        >
          <MagnifyingGlassIcon />
          <span>Search</span>
        </Link>
        <Link
          href={startHref}
          className="mobile-start"
          aria-current={pathname === "/start" ? "page" : undefined}
        >
          <span className="mobile-start-icon">
            <PlusIcon />
          </span>
          <span>Start</span>
        </Link>
        {user ? (
          <>
            <Link
              href="/activity"
              aria-current={pathname === "/activity" ? "page" : undefined}
            >
              <BellIcon />
              <span>Activity</span>
            </Link>
            <Link
              href="/profile"
              aria-current={pathname === "/profile" ? "page" : undefined}
            >
              <UserCircleIcon />
              <span>You</span>
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            aria-current={pathname === "/login" ? "page" : undefined}
          >
            <UserCircleIcon />
            <span>Sign in</span>
          </Link>
        )}
      </nav>
    </>
  );
}
