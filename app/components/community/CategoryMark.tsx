import type { SVGProps } from "react";

import type { CommunityCategory } from "@/lib/community-types";

const paths: Record<CommunityCategory, React.ReactNode> = {
  "Tech & Science": (
    <>
      <path d="M41 24A17 17 0 1 1 24 7" />
      <circle cx="24" cy="24" r="5.5" className="category-mark-fill" />
    </>
  ),
  Creative: (
    <>
      <path d="M31 11A9.5 9.5 0 1 0 22 24A9.5 9.5 0 1 1 13 37" />
      <circle cx="39" cy="24" r="5" className="category-mark-fill" />
    </>
  ),
  Culture: (
    <>
      <path d="M5 22A21 21 0 0 1 43 22M11 33A17 17 0 0 0 37 33" />
      <circle cx="24" cy="25" r="5.5" className="category-mark-fill" />
    </>
  ),
  "Life & Work": (
    <>
      <path d="M7 25A17 17 0 0 0 41 25" />
      <circle cx="24" cy="15" r="7" className="category-mark-fill" />
    </>
  ),
  "Games & Play": (
    <>
      <path d="M5 38A15 15 0 0 1 35 38" />
      <circle cx="39" cy="14" r="6" className="category-mark-fill" />
    </>
  ),
  "Everything Else": (
    <>
      <circle cx="5" cy="24" r="4.5" className="category-mark-fill" />
      <circle cx="17" cy="24" r="4.5" className="category-mark-fill" />
      <path d="M45 25A9.5 9.5 0 1 1 36 14.5" />
    </>
  ),
};

/** Drawn only from loops, arcs, and dots. */
export function CategoryMark({
  category,
  ...props
}: SVGProps<SVGSVGElement> & { category: CommunityCategory }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      {paths[category]}
    </svg>
  );
}
