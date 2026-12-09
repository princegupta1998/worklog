import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { logActivity } from "@/lib/activity";
import { decryptSecret } from "@/lib/crypto";
import { env } from "@/lib/env";
import { applyTaskFilters, dayEnd, dayStart, parseTaskFilters } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { PRIORITY_LABEL, STATUS_LABEL, type TaskPriority, type TaskStatus } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Supabase = Awaited<ReturnType<typeof createClient>>;
const TYPES = ["all", "tasks", "time", "websites", "credentials", "shares", "activity"] as const;
type ExportType = (typeof TYPES)[number];

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

/** PostgREST caps rows per request (default 1000) — page through everything. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < size) break;
  }
  return out;
}

/**
 * Excel dates have no time zone. Convert a UTC timestamp to the wall-clock
 * time in APP_TIMEZONE, so 10:30 IST shows as 10:30 in the sheet.
 */
function xlDateTime(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: env.timeZone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")));
}
function xlDate(date: string | null | undefined): Date | null {
  return date ? new Date(`${date}T00:00:00Z`) : null;
}
const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

function addSheet(
  wb: ExcelJS.Workbook,
  name: string,
  columns: { header: string; key: string; width?: number; fmt?: string }[],
  rows: Record<string, unknown>[],
) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18, style: c.fmt ? { numFmt: c.fmt } : {} }));
  ws.addRows(rows);

  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  ws.eachRow((row, i) => {
    if (i > 1) row.alignment = { vertical: "top", wrapText: true };
  });
  return ws;
}

const DT = "dd-mmm-yyyy hh:mm";
const D = "dd-mmm-yyyy";

/* ---------------------------------------------------------------------------
 * Sheets
 * ------------------------------------------------------------------------- */

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  category: string | null;
  source: string | null;
  tags: string[];
  started_at: string | null;
  due_date: string | null;
  completed_at: string | null;
  estimated_minutes: number | null;
  created_at: string;
  updated_at: string;
  website: { name: string; url: string | null } | null;
  time_entries: { minutes: number }[];
}

async function tasksSheet(wb: ExcelJS.Workbook, supabase: Supabase, sp: URLSearchParams) {
  const filters = parseTaskFilters(Object.fromEntries(sp.entries()));
  const tasks = await fetchAll<TaskRow>((from, to) =>
    applyTaskFilters(supabase.from("tasks").select("*, website:websites(name, url), time_entries(minutes)"), filters).range(from, to),
  );
  const ws = addSheet(
    wb,
    "Tasks",
    [
      { header: "Started", key: "started", width: 18, fmt: DT },
      { header: "Task", key: "title", width: 42 },
      { header: "Website", key: "website", width: 22 },
      { header: "URL", key: "url", width: 28 },
      { header: "Status", key: "status", width: 12 },
      { header: "Priority", key: "priority", width: 10 },
      { header: "Category", key: "category", width: 16 },
      { header: "Source", key: "source", width: 12 },
      { header: "Tags", key: "tags", width: 18 },
      { header: "Due", key: "due", width: 13, fmt: D },
      { header: "Completed", key: "completed", width: 18, fmt: DT },
      { header: "Estimate (h)", key: "est", width: 12, fmt: "0.00" },
      { header: "Time spent (h)", key: "spent", width: 14, fmt: "0.00" },
      { header: "Description", key: "description", width: 60 },
      { header: "Created", key: "created", width: 18, fmt: DT },
      { header: "Last updated", key: "updated", width: 18, fmt: DT },
    ],
    tasks.map((t) => ({
      started: xlDateTime(t.started_at),
      title: t.title,
      website: t.website?.name ?? "",
      url: t.website?.url ?? "",
      status: STATUS_LABEL[t.status],
      priority: PRIORITY_LABEL[t.priority],
      category: t.category ?? "",
      source: t.source ?? "",
      tags: t.tags.join(", "),
      due: xlDate(t.due_date),
      completed: xlDateTime(t.completed_at),
      est: t.estimated_minutes ? hours(t.estimated_minutes) : null,
      spent: hours(t.time_entries.reduce((a, e) => a + e.minutes, 0)),
      description: t.description ?? "",
      created: xlDateTime(t.created_at),
      updated: xlDateTime(t.updated_at),
    })),
  );
  if (tasks.length) {
    const total = ws.addRow({ title: `TOTAL (${tasks.length} tasks)` });
    total.getCell("spent").value = { formula: `SUM(M2:M${tasks.length + 1})` };
    total.font = { bold: true };
  }
  return tasks.length;
}

async function timeSheet(wb: ExcelJS.Workbook, supabase: Supabase, from?: string, to?: string) {
  type Row = { work_date: string; minutes: number; note: string | null; task: { title: string; website: { name: string } | null } | null };
  const rows = await fetchAll<Row>((a, b) => {
    let q = supabase
      .from("time_entries")
      .select("work_date, minutes, note, task:tasks(title, website:websites(name))")
      .order("work_date", { ascending: false });
    if (from) q = q.gte("work_date", from);
    if (to) q = q.lte("work_date", to);
    return q.range(a, b);
  });
  const ws = addSheet(
    wb,
    "Time log",
    [
      { header: "Date", key: "date", width: 13, fmt: D },
      { header: "Task", key: "task", width: 42 },
      { header: "Website", key: "website", width: 22 },
      { header: "Hours", key: "hours", width: 10, fmt: "0.00" },
      { header: "Note", key: "note", width: 60 },
    ],
    rows.map((r) => ({
      date: xlDate(r.work_date),
      task: r.task?.title ?? "",
      website: r.task?.website?.name ?? "",
      hours: hours(r.minutes),
      note: r.note ?? "",
    })),
  );
  if (rows.length) {
    const total = ws.addRow({ task: "TOTAL" });
    total.getCell("hours").value = { formula: `SUM(D2:D${rows.length + 1})` };
    total.font = { bold: true };
  }
  return rows.length;
}

async function websitesSheet(wb: ExcelJS.Workbook, supabase: Supabase) {
  type Row = { name: string; url: string | null; client: string | null; platform: string | null; hosting: string | null; status: string; notes: string | null; created_at: string; tasks: { count: number }[] };
  const rows = await fetchAll<Row>((a, b) => supabase.from("websites").select("*, tasks(count)").order("name").range(a, b));
  addSheet(
    wb,
    "Websites",
    [
      { header: "Name", key: "name", width: 26 },
      { header: "URL", key: "url", width: 32 },
      { header: "Client", key: "client", width: 20 },
      { header: "Platform", key: "platform", width: 20 },
      { header: "Hosting", key: "hosting", width: 16 },
      { header: "Status", key: "status", width: 12 },
      { header: "Tasks", key: "tasks", width: 8 },
      { header: "Notes", key: "notes", width: 50 },
      { header: "Added", key: "created", width: 18, fmt: DT },
    ],
    rows.map((r) => ({ ...r, tasks: r.tasks?.[0]?.count ?? 0, created: xlDateTime(r.created_at) })),
  );
  return rows.length;
}

async function credentialsSheet(wb: ExcelJS.Workbook, supabase: Supabase, includePasswords: boolean) {
  type Row = { id: string; label: string; kind: string; login_url: string | null; username: string | null; notes: string | null; last_rotated_at: string; secret_ciphertext?: string; website: { name: string } | null };
  const cols = `id, label, kind, login_url, username, notes, last_rotated_at, website:websites(name)${includePasswords ? ", secret_ciphertext" : ""}`;
  const rows = await fetchAll<Row>((a, b) => supabase.from("credentials").select(cols).order("label").range(a, b));
  addSheet(
    wb,
    "Credentials",
    [
      { header: "Website", key: "website", width: 22 },
      { header: "Label", key: "label", width: 20 },
      { header: "Type", key: "kind", width: 16 },
      { header: "Login URL", key: "login_url", width: 34 },
      { header: "Username", key: "username", width: 26 },
      ...(includePasswords ? [{ header: "Password", key: "password", width: 24 }] : []),
      { header: "Password last changed", key: "rotated", width: 20, fmt: DT },
      { header: "Notes", key: "notes", width: 40 },
    ],
    rows
      .sort((x, y) => (x.website?.name ?? "").localeCompare(y.website?.name ?? ""))
      .map((r) => ({
        website: r.website?.name ?? "",
        label: r.label,
        kind: r.kind,
        login_url: r.login_url ?? "",
        username: r.username ?? "",
        password: includePasswords && r.secret_ciphertext ? safeDecrypt(r.secret_ciphertext) : undefined,
        rotated: xlDateTime(r.last_rotated_at),
        notes: r.notes ?? "",
      })),
  );
  return rows.length;
}

function safeDecrypt(c: string) {
  try {
    return decryptSecret(c);
  } catch {
    return "(could not decrypt)";
  }
}

async function sharesSheet(wb: ExcelJS.Workbook, supabase: Supabase) {
  type Row = { shared_with: string; contact: string | null; channel: string | null; purpose: string | null; shared_at: string; revoked_at: string | null; credential: { label: string; kind: string; website: { name: string } | null } | null };
  const rows = await fetchAll<Row>((a, b) =>
    supabase
      .from("credential_shares")
      .select("shared_with, contact, channel, purpose, shared_at, revoked_at, credential:credentials(label, kind, website:websites(name))")
      .order("shared_at", { ascending: false })
      .range(a, b),
  );
  addSheet(
    wb,
    "Share log",
    [
      { header: "Shared on", key: "shared", width: 18, fmt: DT },
      { header: "Shared with", key: "with", width: 22 },
      { header: "Contact", key: "contact", width: 24 },
      { header: "Via", key: "channel", width: 12 },
      { header: "Website", key: "website", width: 22 },
      { header: "Credential", key: "credential", width: 20 },
      { header: "Purpose", key: "purpose", width: 40 },
      { header: "Status", key: "status", width: 10 },
      { header: "Revoked on", key: "revoked", width: 18, fmt: DT },
    ],
    rows.map((r) => ({
      shared: xlDateTime(r.shared_at),
      with: r.shared_with,
      contact: r.contact ?? "",
      channel: r.channel ?? "",
      website: r.credential?.website?.name ?? "",
      credential: r.credential ? `${r.credential.label} (${r.credential.kind})` : "",
      purpose: r.purpose ?? "",
      status: r.revoked_at ? "Revoked" : "Active",
      revoked: xlDateTime(r.revoked_at),
    })),
  );
  return rows.length;
}

async function activitySheet(wb: ExcelJS.Workbook, supabase: Supabase, from?: string, to?: string) {
  type Row = { created_at: string; entity_type: string; action: string; summary: string };
  const rows = await fetchAll<Row>((a, b) => {
    let q = supabase.from("activity_log").select("created_at, entity_type, action, summary").order("created_at", { ascending: false });
    if (from) q = q.gte("created_at", dayStart(from));
    if (to) q = q.lte("created_at", dayEnd(to));
    return q.range(a, b);
  });
  addSheet(
    wb,
    "Activity",
    [
      { header: "When", key: "when", width: 18, fmt: DT },
      { header: "Type", key: "entity_type", width: 12 },
      { header: "Action", key: "action", width: 14 },
      { header: "Details", key: "summary", width: 80 },
    ],
    rows.map((r) => ({ ...r, when: xlDateTime(r.created_at) })),
  );
  return rows.length;
}

/* ---------------------------------------------------------------------------
 * Handler
 * ------------------------------------------------------------------------- */

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = request.nextUrl.searchParams;
  const type = (TYPES as readonly string[]).includes(sp.get("type") ?? "") ? (sp.get("type") as ExportType) : "tasks";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("from") ?? "") ? sp.get("from")! : undefined;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("to") ?? "") ? sp.get("to")! : undefined;
  const includePasswords = sp.get("passwords") === "1" && sp.get("confirm") === "1";

  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = "WorkLog";
    wb.created = new Date();

    const counts: Record<string, number> = {};
    if (type === "tasks" || type === "all") counts.tasks = await tasksSheet(wb, supabase, sp);
    if (type === "time" || type === "all") counts.time = await timeSheet(wb, supabase, from, to);
    if (type === "websites" || type === "all") counts.websites = await websitesSheet(wb, supabase);
    if (type === "credentials" || type === "all") counts.credentials = await credentialsSheet(wb, supabase, includePasswords);
    if (type === "shares" || type === "all") counts.shares = await sharesSheet(wb, supabase);
    if (type === "activity" || type === "all") counts.activity = await activitySheet(wb, supabase, from, to);

    const buffer = await wb.xlsx.writeBuffer();
    await logActivity(supabase, {
      entity_type: includePasswords ? "credential" : "task",
      action: "exported",
      summary: `Exported ${type === "all" ? "full work record" : type} to Excel${includePasswords ? " (INCLUDING PASSWORDS)" : ""}`,
      meta: { type, counts, from, to },
    });

    const filename = `worklog-${type}-${todayISO()}.xlsx`;
    return new NextResponse(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: 500 });
  }
}
