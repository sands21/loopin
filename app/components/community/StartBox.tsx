import type { ReactNode } from "react";
import Link from "next/link";

import { loopArc, pointOnLoop } from "@/lib/loop-geometry";

/** The blue way into Start: a loop with one empty seat. */
export function StartBox({
  title,
  href = "/start",
  className = "",
  children,
}: {
  title: string;
  href?: string;
  className?: string;
  children: ReactNode;
}) {
  const [dotX, dotY] = pointOnLoop(60, 47, -50);
  return (
    <Link href={href} className={`thread-box start-box corner-br ${className}`}>
      <svg className="loop-ring" viewBox="0 0 120 120" aria-hidden="true">
        <path
          d={loopArc(60, 47, -6, 262)}
          fill="none"
          stroke="#fff"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <circle className="open-seat" cx={dotX} cy={dotY} r="11" />
      </svg>
      <span className="start-box-title">{title}</span>
      <span className="start-box-copy">{children}</span>
    </Link>
  );
}
