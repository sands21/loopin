/** How someone would say a past moment, to finish a sentence starting "Since". */
export function sinceLabel(since: string, now: string, timeZone: string) {
  const [then, today] = [new Date(since), new Date(now)];
  const dayNumber = (date: Date) =>
    Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone }).format(date)) /
    86_400_000;
  const days = dayNumber(today) - dayNumber(then);
  if (days < 1) return "earlier today";
  if (days < 2) return "yesterday";
  return new Intl.DateTimeFormat(
    "en-GB",
    days < 7 ? { timeZone, weekday: "long" } : { timeZone, day: "numeric", month: "long" },
  ).format(then);
}
