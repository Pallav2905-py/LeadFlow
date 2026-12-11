import { formatDate, formatRelative } from "@/lib/format";

/**
 * "3 minutes ago" text. Server and browser render at slightly different
 * moments, so the text may differ by a few seconds; that is expected and
 * not a real hydration problem.
 */
export function RelativeTime({ value, className, prefix = "", suffix = "" }) {
  if (!value) return null;
  const date = new Date(value);
  return (
    <time dateTime={date.toISOString()} title={formatDate(date)} className={className} suppressHydrationWarning>
      {`${prefix}${formatRelative(date)}${suffix}`}
    </time>
  );
}
