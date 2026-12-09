import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || process.env.APP_TIMEZONE || "Asia/Kolkata";

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // Plain dates (YYYY-MM-DD) have no time zone — format them as-is.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** Today's date (YYYY-MM-DD) in the app's time zone. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function formatMinutes(total: number | null | undefined): string {
  if (!total) return "0m";
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Parses "1h 30m", "1.5h", "90", "90m", "1:30" → minutes. */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const colon = s.match(/^(\d+):(\d{1,2})$/);
  if (colon) return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
  const decimalHours = s.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?$/);
  if (decimalHours) return Math.round(parseFloat(decimalHours[1]) * 60);
  const parts = s.match(/^(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?$/);
  if (parts && (parts[1] || parts[2])) {
    return (parseInt(parts[1] || "0", 10) * 60) + parseInt(parts[2] || "0", 10);
  }
  return null;
}

export function hostname(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function normalizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const v = url.trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function sumMinutes(entries: { minutes: number }[] | null | undefined): number {
  return (entries ?? []).reduce((acc, e) => acc + (e.minutes || 0), 0);
}

/** Escapes characters that have meaning inside a PostgREST `ilike` / `or` filter. */
export function escapeFilter(value: string): string {
  return value.replace(/[%_,()\\]/g, (c) => `\\${c}`);
}
