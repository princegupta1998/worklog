import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, X } from "lucide-react";
import { createTask, deleteTask, updateTask, updateTaskStatus } from "@/actions/tasks";
import { ConfirmAction, StatusSelect } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { TaskFormDialog } from "@/components/forms";
import { PriorityBadge } from "@/components/status";
import { Badge, Button, buttonClass, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { applyTaskFilters, filtersToQuery, parseTaskFilters, type SearchParams } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { PRIORITY_LABEL, STATUS_LABEL, TASK_PRIORITIES, TASK_STATUSES, type TaskWithRelations } from "@/lib/types";
import { formatDate, formatDateTime, formatMinutes, sumMinutes, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Tasks" };

const PAGE_SIZE = 50;

export default async function TasksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseTaskFilters(sp);
  const { supabase } = await requireUser();

  const from = (filters.page - 1) * PAGE_SIZE;
  const query = applyTaskFilters(
    supabase.from("tasks").select("*, website:websites(id, name, url), time_entries(minutes)", { count: "exact" }),
    filters,
  ).range(from, from + PAGE_SIZE - 1);

  const [{ data, count, error }, websitesRes, metaRes] = await Promise.all([
    query,
    supabase.from("websites").select("id, name").order("name"),
    supabase.from("tasks").select("category, source").limit(2000),
  ]);

  const tasks = (data ?? []) as TaskWithRelations[];
  const websites = websitesRes.data ?? [];
  const categories = Array.from(new Set((metaRes.data ?? []).map((r) => r.category).filter(Boolean))) as string[];
  const sources = Array.from(new Set((metaRes.data ?? []).map((r) => r.source).filter(Boolean))) as string[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const today = todayISO();
  const hasFilters = !!(filters.q || filters.status || filters.open || filters.priority || filters.website || filters.category || filters.source || filters.tag || filters.from || filters.to);
  const pageMinutes = tasks.reduce((a, t) => a + sumMinutes(t.time_entries), 0);

  return (
    <>
      <PageHeader
        title="Tasks"
        description={`${total} task${total === 1 ? "" : "s"}${hasFilters ? " match your filters" : ""}`}
        actions={
          <>
            <a href={`/api/export${filtersToQuery({ ...filters, page: 1 }, { type: "tasks" })}`} className={buttonClass("outline")}>
              <Download className="h-4 w-4" /> Export Excel
            </a>
            <TaskFormDialog
              action={createTask}
              websites={websites}
              categories={categories}
              sources={sources}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New task
                </Button>
              }
            />
          </>
        }
      />

      <FilterForm className="mb-4 grid gap-2 rounded-lg border border-zinc-200 bg-white p-3 shadow-xs sm:grid-cols-2 lg:grid-cols-[2fr_repeat(4,1fr)] data-[pending]:opacity-70">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={filters.q} placeholder="Search title, notes, category… (Enter)" className="pl-8" />
        </div>
        <Select name="status" defaultValue={filters.open ? "open" : filters.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          <option value="open">Open (not done)</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
        <Select name="website" defaultValue={filters.website ?? ""} aria-label="Website">
          <option value="">All websites</option>
          <option value="none">— No website —</option>
          {websites.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
        <Select name="priority" defaultValue={filters.priority ?? ""} aria-label="Priority">
          <option value="">All priorities</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </Select>
        <Select name="sort" defaultValue={filters.sort} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="updated">Recently updated</option>
          <option value="due">Due date</option>
          <option value="priority">Priority</option>
        </Select>
        <Select name="category" defaultValue={filters.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select name="source" defaultValue={filters.source ?? ""} aria-label="Source">
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-zinc-500">From</span>
          <Input type="date" name="from" defaultValue={filters.from} aria-label="Started from" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-zinc-500">To</span>
          <Input type="date" name="to" defaultValue={filters.to} aria-label="Started to" />
        </div>
        {filters.tag && <input type="hidden" name="tag" value={filters.tag} />}
        <div className="flex items-center">
          {hasFilters && (
            <Link href="/tasks" className={buttonClass("ghost", "sm")}>
              <X className="h-3.5 w-3.5" /> Clear filters
            </Link>
          )}
        </div>
      </FilterForm>

      {filters.tag && (
        <p className="mb-3 text-sm text-zinc-600">
          Tag: <Badge tone="violet">#{filters.tag}</Badge>{" "}
          <Link href={`/tasks${filtersToQuery({ ...filters, tag: undefined, page: 1 })}`} className="text-xs text-indigo-600 hover:underline">
            remove
          </Link>
        </p>
      )}

      {error ? (
        <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">Couldn’t load tasks: {error.message}</p>
      ) : tasks.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No tasks match these filters" : "No tasks yet"}
          description={hasFilters ? "Try clearing some filters." : "Every piece of work you log here becomes part of your record."}
        />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Website</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Started</th>
                  <th>Due</th>
                  <th className="text-right">Time</th>
                  <th className="w-20" />
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const spent = sumMinutes(t.time_entries);
                  const overdue = t.due_date && t.status !== "done" && t.due_date < today;
                  return (
                    <tr key={t.id} className="hover:bg-zinc-50/60">
                      <td className="max-w-md">
                        <Link href={`/tasks/${t.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                          {t.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {t.category && <span className="text-xs text-zinc-500">{t.category}</span>}
                          {t.source && <span className="text-xs text-zinc-400">· {t.source}</span>}
                          {t.tags.map((tag) => (
                            <Link key={tag} href={`/tasks${filtersToQuery({ ...filters, tag, page: 1 })}`}>
                              <Badge tone="violet" className="text-[10px]">
                                #{tag}
                              </Badge>
                            </Link>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        {t.website ? (
                          <Link href={`/websites/${t.website.id}`} className="text-zinc-700 hover:text-indigo-600">
                            {t.website.name}
                          </Link>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td>
                        <StatusSelect status={t.status} onChange={updateTaskStatus.bind(null, t.id)} />
                      </td>
                      <td>
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="whitespace-nowrap text-xs text-zinc-600">{formatDateTime(t.started_at)}</td>
                      <td className={`whitespace-nowrap text-xs ${overdue ? "font-medium text-red-600" : "text-zinc-600"}`}>
                        {formatDate(t.due_date)}
                      </td>
                      <td className="whitespace-nowrap text-right text-xs tabular-nums text-zinc-700">
                        {formatMinutes(spent)}
                        {t.estimated_minutes ? <span className="text-zinc-400"> / {formatMinutes(t.estimated_minutes)}</span> : null}
                      </td>
                      <td>
                        <div className="flex justify-end">
                          <TaskFormDialog
                            task={t}
                            action={updateTask.bind(null, t.id)}
                            websites={websites}
                            categories={categories}
                            sources={sources}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label="Edit task" title="Edit">
                                <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                              </Button>
                            }
                          />
                          <ConfirmAction
                            title="Delete task"
                            description={`Delete “${t.title}” and its time entries? This can’t be undone.`}
                            action={deleteTask.bind(null, t.id)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-col items-center justify-between gap-2 text-sm text-zinc-500 sm:flex-row">
            <span>
              Showing {from + 1}–{from + tasks.length} of {total} · {formatMinutes(pageMinutes)} logged on this page
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-1">
                <Link
                  aria-disabled={filters.page <= 1}
                  href={`/tasks${filtersToQuery(filters, { page: filters.page - 1 })}`}
                  className={buttonClass("outline", "sm", filters.page <= 1 ? "pointer-events-none opacity-40" : "")}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Link>
                <span className="px-2 tabular-nums">
                  {filters.page} / {pages}
                </span>
                <Link
                  aria-disabled={filters.page >= pages}
                  href={`/tasks${filtersToQuery(filters, { page: filters.page + 1 })}`}
                  className={buttonClass("outline", "sm", filters.page >= pages ? "pointer-events-none opacity-40" : "")}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
