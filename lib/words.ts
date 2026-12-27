import { formatDistanceToNow } from "date-fns";

export function relativeDate(value: string) {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

export function counted(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
