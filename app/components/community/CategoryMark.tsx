import type { CommunityCategory } from "@/lib/community-types";

const paths: Record<CommunityCategory, React.ReactNode> = {
  "Tech & Science": (
    <>
      <circle cx="13" cy="13" r="7.5" />
      <path d="M13 2v3M13 21v3M2 13h3M21 13h3" />
      <circle cx="13" cy="13" r="2.2" className="category-mark-fill" />
    </>
  ),
  Creative: (
    <>
      <path d="M5 18c4-1 5-4 6-8 1-4 5-5 9-3-1 6-4 11-10 13" />
      <path d="M5 18l-1 4 4-1" />
    </>
  ),
  Culture: (
    <>
      <path d="M4 8c3-3 6-3 9 0 3-3 6-3 9 0v10c-3-3-6-3-9 0-3-3-6-3-9 0Z" />
      <path d="M13 8v10" />
    </>
  ),
  "Life & Work": (
    <>
      <path d="M5 13c0-5 3-8 8-8s8 3 8 8-3 8-8 8" />
      <path d="M13 9v8l5 3" />
    </>
  ),
  "Games & Play": (
    <>
      <path d="M8 10h10a5 5 0 0 1 4.7 6.8l-1 2.6a2.5 2.5 0 0 1-4.1.9L15 18h-4l-2.6 2.3a2.5 2.5 0 0 1-4.1-.9l-1-2.6A5 5 0 0 1 8 10Z" />
      <path d="M8 13v4M6 15h4M18 14h.01M20 16h.01" />
    </>
  ),
  "Everything Else": (
    <>
      <circle cx="6" cy="13" r="2.2" className="category-mark-fill" />
      <circle cx="13" cy="13" r="2.2" className="category-mark-fill" />
      <circle cx="20" cy="13" r="2.2" className="category-mark-fill" />
    </>
  ),
};

export function CategoryMark({
  category,
  className,
}: {
  category: CommunityCategory;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 26 26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[category]}
    </svg>
  );
}
