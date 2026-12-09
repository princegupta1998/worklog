import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FilterForm } from "@/components/filter-form";
import { Badge, buttonClass, EmptyState, PageHeader, Select, type Tone } from "@/components/ui";
import type { SearchParams } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import type { ActivityEntry } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Activity" };

const PAGE_SIZE = 100;
const ENTITIES = ["task", "website", "credential", "share", "time_entry"];
const ACTION_TONE: Record<string, Tone> = {
  created: "green",
  updated: "blue",
  status_changed: "violet",
  deleted: "red",
  revealed: "amber",
  shared: "amber",
  revoked: "zinc",
  rotated: "blue",
};

function entityHref(a: ActivityEntry) {
  if (!a.entity_id || a.action === "deleted") return null;
  if (a.entity_type === "task") return `/tasks/${a.entity_id}`;
  if (a.entity_type === "website") return `/websites/${a.entity_id}`;
  if (a.entity_type === "time_entry" && typeof a.meta?.task_id === "string") return `/tasks/${a.meta.task_id}`;
  return null;
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const entity = typeof sp.entity === "string" && ENTITIES.includes(sp.entity) ? sp.entity : "";
  const page = Math.max(1, parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const { supabase } = await requireUser();

  let query = supabase
    .from("activity_log")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (entity) query = query.eq("entity_type", entity);
  const { data, count } = await query;
  const rows = (data ?? []) as ActivityEntry[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => `?${new URLSearchParams({ ...(entity ? { entity } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Activity log" description="Append-only audit trail of everything you do in WorkLog — including each time a password was viewed." />

      <FilterForm className="mb-4 flex">
        <Select name="entity" defaultValue={entity} className="sm:w-56" aria-label="Type">
          <option value="">All activity</option>
          <option value="task">Tasks</option>
          <option value="website">Websites</option>
          <option value="credential">Credentials</option>
          <option value="share">Shares</option>
          <option value="time_entry">Time entries</option>
        </Select>
      </FilterForm>

      {rows.length === 0 ? (
        <EmptyState title="No activity" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Type</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const href = entityHref(a);
                return (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap text-xs text-zinc-500">{formatDateTime(a.created_at)}</td>
                    <td className="text-xs capitalize text-zinc-600">{a.entity_type.replace("_", " ")}</td>
                    <td>
                      <Badge tone={ACTION_TONE[a.action] ?? "zinc"}>{a.action.replace("_", " ")}</Badge>
                    </td>
                    <td className="text-zinc-800">
                      {href ? (
                        <Link href={href} className="hover:text-indigo-600">
                          {a.summary}
                        </Link>
                      ) : (
                        a.summary
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-1 text-sm text-zinc-500">
          <Link href={qs(page - 1)} className={buttonClass("outline", "sm", page <= 1 ? "pointer-events-none opacity-40" : "")}>
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Link>
          <span className="px-2 tabular-nums">
            {page} / {pages}
          </span>
          <Link href={qs(page + 1)} className={buttonClass("outline", "sm", page >= pages ? "pointer-events-none opacity-40" : "")}>
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </>
  );
}
