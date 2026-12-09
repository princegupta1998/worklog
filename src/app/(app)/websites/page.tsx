import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Plus, Search } from "lucide-react";
import { createWebsite } from "@/actions/websites";
import { FilterForm } from "@/components/filter-form";
import { WebsiteFormDialog } from "@/components/forms";
import { WebsiteStatusBadge } from "@/components/status";
import { Button, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import type { SearchParams } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { WEBSITE_STATUSES, type Website } from "@/lib/types";
import { escapeFilter, formatDate, hostname } from "@/lib/utils";

export const metadata: Metadata = { title: "Websites" };

type Row = Website & { tasks: { count: number }[]; credentials: { count: number }[] };

export default async function WebsitesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && (WEBSITE_STATUSES as readonly string[]).includes(sp.status) ? sp.status : "";
  const { supabase } = await requireUser();

  let query = supabase.from("websites").select("*, tasks(count), credentials(count)").order("name");
  if (q) {
    const s = escapeFilter(q);
    query = query.or(`name.ilike.%${s}%,url.ilike.%${s}%,client.ilike.%${s}%,platform.ilike.%${s}%,hosting.ilike.%${s}%`);
  }
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  const sites = (data ?? []) as Row[];

  return (
    <>
      <PageHeader
        title="Websites"
        description={`${sites.length} website${sites.length === 1 ? "" : "s"}`}
        actions={
          <WebsiteFormDialog
            action={createWebsite}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> Add website
              </Button>
            }
          />
        }
      />

      <FilterForm className="mb-4 flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-3 shadow-xs sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={q} placeholder="Search name, URL, client, platform… (Enter)" className="pl-8" />
        </div>
        <Select name="status" defaultValue={status} className="sm:w-48" aria-label="Status">
          <option value="">All statuses</option>
          {WEBSITE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </Select>
      </FilterForm>

      {error ? (
        <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">Couldn’t load websites: {error.message}</p>
      ) : sites.length === 0 ? (
        <EmptyState title={q || status ? "No websites match" : "No websites yet"} description="Add the sites you work on to link tasks and credentials to them." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Website</th>
                <th>Client</th>
                <th>Platform</th>
                <th>Hosting</th>
                <th>Status</th>
                <th className="text-right">Tasks</th>
                <th className="text-right">Credentials</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {sites.map((w) => (
                <tr key={w.id} className="hover:bg-zinc-50/60">
                  <td>
                    <Link href={`/websites/${w.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                      {w.name}
                    </Link>
                    {w.url && (
                      <a href={w.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600">
                        {hostname(w.url)} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </td>
                  <td className="text-zinc-700">{w.client ?? "—"}</td>
                  <td className="text-zinc-700">{w.platform ?? "—"}</td>
                  <td className="text-zinc-700">{w.hosting ?? "—"}</td>
                  <td>
                    <WebsiteStatusBadge status={w.status} />
                  </td>
                  <td className="text-right tabular-nums">
                    <Link href={`/tasks?website=${w.id}`} className="hover:text-indigo-600">
                      {w.tasks?.[0]?.count ?? 0}
                    </Link>
                  </td>
                  <td className="text-right tabular-nums">{w.credentials?.[0]?.count ?? 0}</td>
                  <td className="whitespace-nowrap text-xs text-zinc-500">{formatDate(w.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
