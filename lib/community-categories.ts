import type { CommunityCategory } from "./community-types";

export interface CategoryDefinition {
  name: CommunityCategory;
  shortName: string;
  description: string;
  tone: "tech" | "creative" | "culture" | "life" | "games" | "else";
}

export const COMMUNITY_CATEGORIES: CategoryDefinition[] = [
  {
    name: "Tech & Science",
    shortName: "Tech & Science",
    description: "Code, tools, research, and how things work.",
    tone: "tech",
  },
  {
    name: "Creative",
    shortName: "Creative",
    description: "Design, writing, music, and making things.",
    tone: "creative",
  },
  {
    name: "Culture",
    shortName: "Culture",
    description: "Film, music, books, and what they leave with us.",
    tone: "culture",
  },
  {
    name: "Life & Work",
    shortName: "Life & Work",
    description: "Careers, habits, relationships, and everyday life.",
    tone: "life",
  },
  {
    name: "Games & Play",
    shortName: "Games & Play",
    description: "Games, sport, hobbies, and friendly competition.",
    tone: "games",
  },
  {
    name: "Everything Else",
    shortName: "Everything Else",
    description: "The conversations that do not need a neat box.",
    tone: "else",
  },
];

const categoryAliases: Record<string, CommunityCategory> = {
  "tech & science": "Tech & Science",
  technology: "Tech & Science",
  education: "Tech & Science",
  creative: "Creative",
  culture: "Culture",
  entertainment: "Culture",
  lifestyle: "Life & Work",
  business: "Life & Work",
  "life & work": "Life & Work",
  games: "Games & Play",
  gaming: "Games & Play",
  "games & play": "Games & Play",
  general: "Everything Else",
  "everything else": "Everything Else",
};

export function normalizeCommunityCategory(
  category: string | null | undefined,
): CommunityCategory {
  if (!category) return "Everything Else";
  return categoryAliases[category.trim().toLowerCase()] ?? "Everything Else";
}

export function getCategoryDefinition(category: CommunityCategory) {
  return COMMUNITY_CATEGORIES.find((item) => item.name === category)!;
}
