"use client";

import { FormEvent, useEffect, useState } from "react";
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
import type { ClaimableIdentity } from "@/lib/community-types";
import { supabase } from "@/lib/supabase/client";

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
  const [claimableCount, setClaimableCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setClaimableCount(0);
      return;
    }

    let active = true;
    const loadClaimableCount = () => {
      supabase.rpc("get_my_claimable_identities").then(({ data }) => {
        if (!active || !data || typeof data !== "object") return;
        const payload = data as { identities?: ClaimableIdentity[] };
        setClaimableCount(
          Array.isArray(payload.identities) ? payload.identities.length : 0,
        );
      });
    };

    loadClaimableCount();
    window.addEventListener("loopin:identity-changed", loadClaimableCount);

    return () => {
      active = false;
      window.removeEventListener("loopin:identity-changed", loadClaimableCount);
    };
  }, [user]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  const name = profile?.display_name || user?.email?.split("@")[0] || "Member";
  const startHref = "/start";
  const signingIn = ["/login", "/register", "/reset-password"].includes(pathname);
  const signInHref =
    pathname === "/" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`;

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="site-brand" aria-label="Loopin community home">
            <LoopMark className="site-brand-mark" />
            <span>Loopin</span>
          </Link>

          {pathname === "/search" ? (
            <span className="header-search" />
          ) : (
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
          )}

          <nav className="header-actions" aria-label="Primary navigation">
            {user ? (
              <Link
                href="/activity"
                className="header-icon-button"
                aria-current={pathname === "/activity" ? "page" : undefined}
                aria-label={
                  claimableCount
                    ? `Activity, ${claimableCount} ${
                        claimableCount === 1 ? "identity" : "identities"
                      } ready to claim`
                    : "Activity"
                }
              >
                <BellIcon />
                {claimableCount ? (
                  <span className="activity-count">{claimableCount}</span>
                ) : null}
              </Link>
            ) : signingIn ? null : (
              <Link href={signInHref} className="header-text-link">
                Sign in
              </Link>
            )}
            {pathname === startHref ? null : (
              <Link
                href={startHref}
                className={`button button-primary header-start ${
                  signingIn ? "header-start-quiet" : ""
                }`}
              >
                Start
              </Link>
            )}
            {isLoading ? (
              <span className="header-avatar header-avatar-loading" aria-hidden="true" />
            ) : user ? (
              <Link
                href="/profile"
                className="header-avatar"
                aria-label="Your profile"
                aria-current={pathname === "/profile" ? "page" : undefined}
              >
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
              {claimableCount ? (
                <span className="activity-count mobile-activity-count">
                  {claimableCount}
                </span>
              ) : null}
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
            href={signInHref}
            aria-current={signingIn ? "page" : undefined}
            // Already here. Following the link would forget where they came from.
            onClick={(event) => signingIn && event.preventDefault()}
          >
            <UserCircleIcon />
            <span>Sign in</span>
          </Link>
        )}
      </nav>
    </>
  );
}
