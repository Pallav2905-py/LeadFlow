import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from "date-fns";

/** "8 Dec 2026" */
export function formatDate(value) {
  if (!value) return "—";
  return format(new Date(value), "d MMM yyyy");
}

/** "8 Dec 2026, 14:30" */
export function formatDateTime(value) {
  if (!value) return "—";
  return format(new Date(value), "d MMM yyyy, HH:mm");
}

/** "Today, 14:30" / "Tomorrow, 09:00" / "12 Dec, 10:00" */
export function formatDueDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  const time = format(date, "HH:mm");
  if (isToday(date)) return `Today, ${time}`;
  if (isTomorrow(date)) return `Tomorrow, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  return format(date, "d MMM, HH:mm");
}

/** "3 hours ago" */
export function formatRelative(value) {
  if (!value) return "—";
  return formatDistanceToNowStrict(new Date(value), { addSuffix: true });
}

/** Seconds → "4:05" or "1:02:05". */
export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Seconds → "mm:ss" for form fields. */
export function toMmSs(seconds) {
  if (seconds === null || seconds === undefined) return "";
  const m = Math.floor(seconds / 60);
  return `${String(m).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Bytes → "4.2 MB". */
export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Value for <input type="datetime-local"> in the browser's time zone. */
export function toDateTimeLocal(value) {
  const date = value ? new Date(value) : new Date();
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/** Initials for avatars: "Priya Sharma" → "PS". */
export function initials(name) {
  if (!name) return "?";
  const cleaned = name.replace(/\[[^\]]*\]/g, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Thousands separators with tabular digits handled by CSS. */
export function formatNumber(value) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN").format(value);
}

/** Greeting for the dashboard header based on the local hour. */
export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
