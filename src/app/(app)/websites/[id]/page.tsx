import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Pencil, Plus } from "lucide-react";
import { createCredential } from "@/actions/credentials";
import { createTask, updateTaskStatus } from "@/actions/tasks";
import { deleteWebsite, updateWebsite } from "@/actions/websites";
import { ConfirmAction, StatusSelect } from "@/components/client-bits";
import { CredentialCard } from "@/components/credential-card";
import { CredentialFormDialog, TaskFormDialog, WebsiteFormDialog } from "@/components/forms";
import { WebsiteStatusBadge } from "@/components/status";
import { Button, buttonClass, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import type { Credential, CredentialShare, TaskWithRelations, Website } from "@/lib/types";
import { formatDateTime, formatMinutes, hostname, sumMinutes } from "@/lib/utils";

export const metadata: Metadata = { title: "Website" };

const CREDENTIAL_COLUMNS = "id, website_id, label, kind, login_url, username, notes, last_rotated_at, created_at, updated_at";

export default async function WebsitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireUser();

  const [siteRes, tasksRes, credsRes, websitesRes] = await Promise.all([
    supabase.from("websites").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("tasks")
      .select("*, website:websites(id, name, url), time_entries(minutes)")
      .eq("website_id", id)
      .order("started_at", { ascending: false, nullsFirst: false })
      .limit(200),
    // Never select secret_ciphertext for listing — it's only read on explicit reveal.
    supabase.from("credentials").select(CREDENTIAL_COLUMNS).eq("website_id", id).order("label"),
    supabase.from("websites").select("id, name").order("name"),
  ]);
  if (!siteRes.data) notFound();

  const site = siteRes.data as Website;
  const tasks = (tasksRes.data ?? []) as TaskWithRelations[];
  const creds = (credsRes.data ?? []) as Credential[];

  const { data: sharesData } = creds.length
    ? await supabase
        .from("credential_shares")
        .select("*")
        .in("credential_id", creds.map((c) => c.id))
        .order("shared_at", { ascending: false })
    : { data: [] as CredentialShare[] };
  const shares = (sharesData ?? []) as CredentialShare[];

  const totalMinutes = tasks.reduce((a, t) => a + sumMinutes(t.time_entries), 0);
  const doneCount = tasks.filter((t) => t.status === "done").length;

  return (
    <>
      <Link href="/websites" className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800">
        <ArrowLeft className="h-4 w-4" /> All websites
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {site.name} <WebsiteStatusBadge status={site.status} />
          </span>
        }
        description={
          site.url ? (
            <a href={site.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-indigo-600">
              {hostname(site.url)} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : undefined
        }
        actions={
          <>
            <a href={`/api/export?type=tasks&website=${site.id}`} className={buttonClass("outline")}>
              <Download className="h-4 w-4" /> Export tasks
            </a>
            <WebsiteFormDialog
              website={site}
              action={updateWebsite.bind(null, site.id)}
              trigger={
                <Button variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              }
            />
            <ConfirmAction
              title="Delete website"
              description="Delete this website? Its credentials and share history will be permanently deleted. Tasks are kept but unlinked."
              action={deleteWebsite.bind(null, site.id)}
              redirectTo="/websites"
              trigger={<Button variant="danger">Delete</Button>}
            />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Tasks", tasks.length],
          ["Completed", doneCount],
          ["Time logged", formatMinutes(totalMinutes)],
          ["Credentials", creds.length],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-zinc-500">{k}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          <Card>
            <CardHeader
              title="Tasks on this website"
              action={
                <TaskFormDialog
                  action={createTask}
                  websites={websitesRes.data ?? []}
                  defaultWebsiteId={site.id}
                  trigger={
                    <Button size="sm">
                      <Plus className="h-3.5 w-3.5" /> New task
                    </Button>
                  }
                />
              }
            />
            {tasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No tasks for this website yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <Link href={`/tasks/${t.id}`} className="block truncate text-sm font-medium text-zinc-900 hover:text-indigo-600">
                        {t.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {formatDateTime(t.started_at)}
                        {t.category && ` · ${t.category}`} · {formatMinutes(sumMinutes(t.time_entries))}
                      </p>
                    </div>
                    <StatusSelect status={t.status} onChange={updateTaskStatus.bind(null, t.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {site.notes || site.client || site.platform || site.hosting ? (
            <Card>
              <CardHeader title="Details" />
              <dl className="grid gap-x-6 gap-y-3 px-5 py-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-zinc-500">Client</dt>
                  <dd>{site.client ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Platform</dt>
                  <dd>{site.platform ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Hosting</dt>
                  <dd>{site.hosting ?? "—"}</dd>
                </div>
                {site.notes && <p className="whitespace-pre-wrap text-zinc-700 sm:col-span-3">{site.notes}</p>}
              </dl>
            </Card>
          ) : null}
        </div>

        <div className="space-y-4 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Credentials</h2>
            <CredentialFormDialog
              action={createCredential.bind(null, site.id)}
              trigger={
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" /> Add credential
                </Button>
              }
            />
          </div>
          {creds.length === 0 ? (
            <EmptyState title="No credentials saved" description="Store WP admin, hosting, FTP logins etc. — encrypted." />
          ) : (
            creds.map((c) => <CredentialCard key={c.id} credential={c} shares={shares.filter((s) => s.credential_id === c.id)} />)
          )}
        </div>
      </div>
    </>
  );
}
