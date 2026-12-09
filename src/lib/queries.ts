import "server-only";
import { env } from "@/lib/env";
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from "@/lib/types";
import { escapeFilter } from "@/lib/utils";

export type SearchParams = Record<string, string | string[] | undefined>;

export interface TaskFilters {
  q?: string;
  status?: TaskStatus;
  open?: boolean; // everything except done
  priority?: TaskPriority;
  website?: string;
  category?: string;
  source?: string;
  tag?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  sort: "newest" | "oldest" | "due" | "priority" | "updated";
  page: number;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function parseTaskFilters(sp: SearchParams): TaskFilters {
  const status = one(sp.status);
  const priority = one(sp.priority);
  const sort = one(sp.sort);
  const from = one(sp.from);
  const to = one(sp.to);
  return {
    q: one(sp.q),
    status: TASK_STATUSES.includes(status as TaskStatus) ? (status as TaskStatus) : undefined,
    open: status === "open",
    priority: TASK_PRIORITIES.includes(priority as TaskPriority) ? (priority as TaskPriority) : undefined,
    website: one(sp.website),
    category: one(sp.category),
    source: one(sp.source),
    tag: one(sp.tag),
    from: isDate(from) ? from : undefined,
    to: isDate(to) ? to : undefined,
    sort: (["newest", "oldest", "due", "priority", "updated"] as const).find((s) => s === sort) ?? "newest",
    page: Math.max(1, parseInt(one(sp.page) ?? "1", 10) || 1),
  };
}

/** "+05:30" for Asia/Kolkata on the given date (handles DST zones too). */
function tzOffset(date: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: env.timeZone(), timeZoneName: "longOffset" })
    .formatToParts(new Date(`${date}T12:00:00Z`))
    .find((p) => p.type === "timeZoneName")?.value;
  const m = part?.match(/GMT([+-]\d{2}:\d{2})/);
  return m ? m[1] : "+00:00";
}

export function dayStart(date: string) {
  return `${date}T00:00:00${tzOffset(date)}`;
}
export function dayEnd(date: string) {
  return `${date}T23:59:59.999${tzOffset(date)}`;
}

// Minimal structural type so this works with any Supabase select builder.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

export function applyTaskFilters<Q extends Query>(query: Q, f: TaskFilters): Q {
  let q: Query = query;
  if (f.q) {
    const s = escapeFilter(f.q);
    q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%,category.ilike.%${s}%`);
  }
  if (f.status) q = q.eq("status", f.status);
  if (f.open) q = q.neq("status", "done");
  if (f.priority) q = q.eq("priority", f.priority);
  if (f.website === "none") q = q.is("website_id", null);
  else if (f.website) q = q.eq("website_id", f.website);
  if (f.category) q = q.eq("category", f.category);
  if (f.source) q = q.eq("source", f.source);
  if (f.tag) q = q.contains("tags", [f.tag]);
  if (f.from) q = q.gte("started_at", dayStart(f.from));
  if (f.to) q = q.lte("started_at", dayEnd(f.to));

  switch (f.sort) {
    case "oldest":
      q = q.order("started_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true });
      break;
    case "due":
      q = q.order("due_date", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false });
      break;
    case "priority":
      q = q.order("priority", { ascending: false }).order("created_at", { ascending: false });
      break;
    case "updated":
      q = q.order("updated_at", { ascending: false });
      break;
    default:
      q = q.order("started_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  }
  return q as Q;
}

/** Rebuild a query string from filters (for pagination + export links). */
export function filtersToQuery(f: Partial<TaskFilters>, overrides: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams();
  const entries: Record<string, string | number | undefined> = {
    q: f.q,
    status: f.open ? "open" : f.status,
    priority: f.priority,
    website: f.website,
    category: f.category,
    source: f.source,
    tag: f.tag,
    from: f.from,
    to: f.to,
    sort: f.sort && f.sort !== "newest" ? f.sort : undefined,
    page: f.page && f.page > 1 ? f.page : undefined,
    ...overrides,
  };
  for (const [k, v] of Object.entries(entries)) if (v !== undefined && v !== "") params.set(k, String(v));
  const s = params.toString();
  return s ? `?${s}` : "";
}
