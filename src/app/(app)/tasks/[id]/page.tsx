import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Copy, ExternalLink, Pencil, Plus } from "lucide-react";
import { addTimeEntry, deleteTask, deleteTimeEntry, duplicateTask, updateTask, updateTaskStatus } from "@/actions/tasks";
import { ConfirmAction, StatusSelect } from "@/components/client-bits";
import { TaskFormDialog, TimeEntryDialog } from "@/components/forms";
import { PriorityBadge } from "@/components/status";
import { Badge, Button, Card, CardHeader, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import type { ActivityEntry, Task, TimeEntry, Website } from "@/lib/types";
import { formatDate, formatDateTime, formatMinutes, hostname, sumMinutes } from "@/lib/utils";

export const metadata: Metadata = { title: "Task" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireUser();

  const [taskRes, entriesRes, activityRes, websitesRes] = await Promise.all([
    supabase.from("tasks").select("*, website:websites(id, name, url)").eq("id", id).maybeSingle(),
    supabase.from("time_entries").select("*").eq("task_id", id).order("work_date", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("activity_log").select("*").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("websites").select("id, name").order("name"),
  ]);
  if (!taskRes.data) notFound();

  const task = taskRes.data as Task & { website: Pick<Website, "id" | "name" | "url"> | null };
  const entries = (entriesRes.data ?? []) as TimeEntry[];
  const activity = (activityRes.data ?? []) as ActivityEntry[];
  const spent = sumMinutes(entries);
  const pct = task.estimated_minutes ? Math.min(100, Math.round((spent / task.estimated_minutes) * 100)) : null;

  const meta: [string, React.ReactNode][] = [
    ["Status", <StatusSelect key="s" status={task.status} onChange={updateTaskStatus.bind(null, task.id)} />],
    ["Priority", <PriorityBadge key="p" priority={task.priority} />],
    [
      "Website",
      task.website ? (
        <span key="w" className="flex items-center gap-1.5">
          <Link href={`/websites/${task.website.id}`} className="text-indigo-600 hover:underline">
            {task.website.name}
          </Link>
          {task.website.url && (
            <a href={task.website.url} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-zinc-600" title={hostname(task.website.url)}>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </span>
      ) : (
        "—"
      ),
    ],
    ["Category", task.category ?? "—"],
    ["Source", task.source ?? "—"],
    ["Started", formatDateTime(task.started_at)],
    ["Due", formatDate(task.due_date)],
    ["Completed", formatDateTime(task.completed_at)],
    ["Created", formatDateTime(task.created_at)],
    ["Last updated", formatDateTime(task.updated_at)],
  ];

  return (
    <>
      <Link href="/tasks" className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800">
        <ArrowLeft className="h-4 w-4" /> All tasks
      </Link>
      <PageHeader
        title={task.title}
        actions={
          <>
            <ConfirmAction
              title="Duplicate task"
              description="Create a copy of this task (status To do, no time entries)?"
              confirmLabel="Duplicate"
              variant="primary"
              action={duplicateTask.bind(null, task.id)}
              trigger={
                <Button variant="outline">
                  <Copy className="h-4 w-4" /> Duplicate
                </Button>
              }
            />
            <TaskFormDialog
              task={task}
              action={updateTask.bind(null, task.id)}
              websites={websitesRes.data ?? []}
              trigger={
                <Button variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              }
            />
            <ConfirmAction
              title="Delete task"
              description="Delete this task and all its time entries? This can’t be undone."
              action={deleteTask.bind(null, task.id)}
              redirectTo="/tasks"
              trigger={<Button variant="danger">Delete</Button>}
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Description" />
            <div className="px-5 py-4">
              {task.description ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">{task.description}</p>
              ) : (
                <p className="text-sm text-zinc-400">No description.</p>
              )}
              {task.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {task.tags.map((t) => (
                    <Link key={t} href={`/tasks?tag=${encodeURIComponent(t)}`}>
                      <Badge tone="violet">#{t}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Time log"
              description={`${formatMinutes(spent)} total${task.estimated_minutes ? ` of ${formatMinutes(task.estimated_minutes)} estimated` : ""}`}
              action={
                <TimeEntryDialog
                  action={addTimeEntry.bind(null, task.id)}
                  trigger={
                    <Button size="sm">
                      <Plus className="h-3.5 w-3.5" /> Log time
                    </Button>
                  }
                />
              }
            />
            {pct !== null && (
              <div className="px-5 pt-4">
                <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                  <div className={`h-full rounded-full ${spent > (task.estimated_minutes ?? 0) ? "bg-amber-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}
            {entries.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No time logged yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {entries.map((e) => (
                  <li key={e.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 gap-3">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium tabular-nums text-zinc-900">
                          {formatMinutes(e.minutes)} <span className="font-normal text-zinc-500">· {formatDate(e.work_date)}</span>
                        </p>
                        {e.note && <p className="mt-0.5 whitespace-pre-wrap text-sm text-zinc-600">{e.note}</p>}
                      </div>
                    </div>
                    <ConfirmAction title="Remove time entry" description="Remove this time entry?" confirmLabel="Remove" action={deleteTimeEntry.bind(null, e.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <dl className="divide-y divide-zinc-100">
              {meta.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="text-right text-zinc-800">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHeader title="History" />
            {activity.length === 0 ? (
              <p className="px-5 py-6 text-sm text-zinc-500">No history.</p>
            ) : (
              <ol className="space-y-3 px-5 py-4">
                {activity.map((a) => (
                  <li key={a.id} className="relative border-l-2 border-zinc-200 pl-3">
                    <p className="text-sm text-zinc-700">{a.summary}</p>
                    <p className="text-xs text-zinc-400">{formatDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
