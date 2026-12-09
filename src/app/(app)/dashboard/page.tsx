import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Plus } from "lucide-react";
import { createTask, updateTaskStatus } from "@/actions/tasks";
import { StatusSelect } from "@/components/client-bits";
import { TaskFormDialog } from "@/components/forms";
import { PriorityBadge } from "@/components/status";
import { Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { dayStart } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import type { ActivityEntry, TaskWithRelations } from "@/lib/types";
import { formatDate, formatDateTime, formatMinutes, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

function shiftDate(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const chartStart = shiftDate(today, -13);
  const weekStart = shiftDate(today, -6);

  const [openRes, inProgressRes, doneMonthRes, websitesRes, sharesRes, timeRes, dueRes, activityRes, websiteListRes] =
    await Promise.all([
      supabase.from("tasks").select("id", { count: "exact", head: true }).neq("status", "done"),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "in_progress"),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "done").gte("completed_at", dayStart(monthStart)),
      supabase.from("websites").select("id", { count: "exact", head: true }).neq("status", "archived"),
      supabase.from("credential_shares").select("id", { count: "exact", head: true }).is("revoked_at", null),
      supabase.from("time_entries").select("work_date, minutes").gte("work_date", chartStart),
      supabase
        .from("tasks")
        .select("*, website:websites(id, name, url), time_entries(minutes)")
        .neq("status", "done")
        .not("due_date", "is", null)
        .lte("due_date", shiftDate(today, 7))
        .order("due_date", { ascending: true })
        .limit(8),
      supabase.from("activity_log").select("*").order("created_at", { ascending: false }).limit(10),
      supabase.from("websites").select("id, name").order("name"),
    ]);

  // Hours per day for the last 14 days
  const byDay = new Map<string, number>();
  for (let i = 0; i < 14; i++) byDay.set(shiftDate(chartStart, i), 0);
  for (const e of timeRes.data ?? []) byDay.set(e.work_date, (byDay.get(e.work_date) ?? 0) + e.minutes);
  const days = Array.from(byDay.entries());
  const maxMinutes = Math.max(60, ...days.map(([, m]) => m));
  const weekMinutes = days.filter(([d]) => d >= weekStart).reduce((a, [, m]) => a + m, 0);

  const due = (dueRes.data ?? []) as TaskWithRelations[];
  const activity = (activityRes.data ?? []) as ActivityEntry[];

  const stats = [
    { label: "Open tasks", value: openRes.count ?? 0, href: "/tasks?status=open" },
    { label: "In progress", value: inProgressRes.count ?? 0, href: "/tasks?status=in_progress" },
    { label: "Done this month", value: doneMonthRes.count ?? 0, href: `/tasks?status=done` },
    { label: "Logged last 7 days", value: formatMinutes(weekMinutes), href: "/tasks?sort=updated" },
    { label: "Active websites", value: websitesRes.count ?? 0, href: "/websites" },
    { label: "Active shares", value: sharesRes.count ?? 0, href: "/shares?state=active" },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your work at a glance."
        actions={
          <TaskFormDialog
            action={createTask}
            websites={websiteListRes.data ?? []}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> New task
              </Button>
            }
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group rounded-lg border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-indigo-300">
            <p className="text-xs font-medium text-zinc-500">{s.label}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight text-zinc-900">{s.value}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Time logged" description="Last 14 days" />
          <div className="px-5 pb-4 pt-6">
            <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Bar chart of minutes logged per day for the last 14 days">
              {days.map(([d, m]) => (
                <div key={d} className="group relative flex h-full flex-1 flex-col justify-end">
                  <div
                    className="w-full rounded-t-[4px] bg-indigo-500 transition-colors group-hover:bg-indigo-600"
                    style={{ height: m ? `${Math.max(3, (m / maxMinutes) * 100)}%` : "2px", opacity: m ? 1 : 0.25 }}
                  />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs text-white shadow group-hover:block">
                    {formatDate(d)} · <span className="font-semibold">{formatMinutes(m)}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between border-t border-zinc-100 pt-2 text-[11px] text-zinc-500">
              <span>{formatDate(chartStart)}</span>
              <span>{formatDate(today)}</span>
            </div>
            <table className="sr-only">
              <caption>Minutes logged per day</caption>
              <tbody>
                {days.map(([d, m]) => (
                  <tr key={d}>
                    <td>{d}</td>
                    <td>{m}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Due soon & overdue"
            description="Open tasks due within 7 days"
            action={
              <Link href="/tasks?status=open&sort=due" className="text-xs font-medium text-indigo-600 hover:underline">
                View all
              </Link>
            }
          />
          {due.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-zinc-500">Nothing due. Nice.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {due.map((t) => {
                const overdue = t.due_date! < today;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <Link href={`/tasks/${t.id}`} className="block truncate text-sm font-medium text-zinc-900 hover:text-indigo-600">
                        {t.title}
                      </Link>
                      <p className={`mt-0.5 flex items-center gap-1 text-xs ${overdue ? "text-red-600" : "text-zinc-500"}`}>
                        {overdue && <AlertTriangle className="h-3 w-3" />}
                        {overdue ? "Overdue · " : "Due "}
                        {formatDate(t.due_date)}
                        {t.website && <span className="text-zinc-400"> · {t.website.name}</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <PriorityBadge priority={t.priority} />
                      <StatusSelect status={t.status} onChange={updateTaskStatus.bind(null, t.id)} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Recent activity"
          action={
            <Link href="/activity" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">
              Full log <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
        {activity.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No activity yet" description="Create your first website and task to get started." />
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {activity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                <span className="min-w-0 truncate text-zinc-700">{a.summary}</span>
                <span className="shrink-0 text-xs text-zinc-400">{formatDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
