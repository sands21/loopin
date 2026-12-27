/** Markdown source to one line of plain text, for previews. */
export function plainExcerpt(source: string) {
  return source
    .replace(/!?\[([^\]]*)\]\([^)\s]*\)?/g, "$1")
    .replace(/^\s*(?:>|#{1,6}|[-*+])\s+/gm, "")
    .replace(/\*\*|~~|`+/g, "")
    .replace(/(^|[\s(“"])[*_]{1,2}(?=\S)/g, "$1")
    .replace(/(\S)[*_]{1,2}(?=[\s).,!?;:”"…]|$)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
