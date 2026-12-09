import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Download, Search, Undo2 } from "lucide-react";
import { revokeShare } from "@/actions/credentials";
import { ConfirmAction } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { Badge, Button, buttonClass, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import type { SearchParams } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import type { CredentialShare } from "@/lib/types";
import { escapeFilter, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Share log" };

type Row = CredentialShare & {
  credential: { id: string; label: string; kind: string; last_rotated_at: string; website: { id: string; name: string } | null } | null;
};

export default async function SharesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const state = sp.state === "active" || sp.state === "revoked" ? sp.state : "";
  const { supabase } = await requireUser();

  let query = supabase
    .from("credential_shares")
    .select("*, credential:credentials(id, label, kind, last_rotated_at, website:websites(id, name))")
    .order("shared_at", { ascending: false })
    .limit(1000);
  if (q) {
    const s = escapeFilter(q);
    query = query.or(`shared_with.ilike.%${s}%,contact.ilike.%${s}%,purpose.ilike.%${s}%,channel.ilike.%${s}%`);
  }
  if (state === "active") query = query.is("revoked_at", null);
  if (state === "revoked") query = query.not("revoked_at", "is", null);

  const { data, error } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const people = new Set(rows.filter((r) => !r.revoked_at).map((r) => r.shared_with.toLowerCase())).size;

  return (
    <>
      <PageHeader
        title="Share log"
        description={`Every time you gave someone access. ${people} ${people === 1 ? "person has" : "people have"} active access in this view.`}
        actions={
          <a href="/api/export?type=shares" className={buttonClass("outline")}>
            <Download className="h-4 w-4" /> Export Excel
          </a>
        }
      />

      <FilterForm className="mb-4 flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-3 shadow-xs sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={q} placeholder="Search person, contact, purpose… (Enter)" className="pl-8" />
        </div>
        <Select name="state" defaultValue={state} className="sm:w-48" aria-label="State">
          <option value="">All shares</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
        </Select>
      </FilterForm>

      {error ? (
        <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">Couldn’t load shares: {error.message}</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No shares recorded" description="Use “Record share” on any credential whenever you give someone a login." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Shared with</th>
                <th>Credential</th>
                <th>Website</th>
                <th>Via</th>
                <th>Shared on</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const needsRotation = s.revoked_at && s.credential && new Date(s.credential.last_rotated_at) < new Date(s.revoked_at);
                return (
                  <tr key={s.id}>
                    <td>
                      <p className="font-medium text-zinc-900">{s.shared_with}</p>
                      {s.contact && <p className="text-xs text-zinc-500">{s.contact}</p>}
                      {s.purpose && <p className="mt-0.5 max-w-xs text-xs text-zinc-500">{s.purpose}</p>}
                    </td>
                    <td>
                      {s.credential?.label ?? "—"}
                      <p className="text-xs text-zinc-500">{s.credential?.kind}</p>
                    </td>
                    <td>
                      {s.credential?.website ? (
                        <Link href={`/websites/${s.credential.website.id}`} className="text-zinc-700 hover:text-indigo-600">
                          {s.credential.website.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="text-zinc-700">{s.channel ?? "—"}</td>
                    <td className="whitespace-nowrap text-xs text-zinc-600">{formatDateTime(s.shared_at)}</td>
                    <td>
                      {s.revoked_at ? (
                        <div>
                          <Badge>Revoked</Badge>
                          <p className="mt-1 text-xs text-zinc-500">{formatDateTime(s.revoked_at)}</p>
                          {needsRotation && (
                            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700">
                              <AlertTriangle className="h-3 w-3" /> Change password
                            </p>
                          )}
                        </div>
                      ) : (
                        <Badge tone="amber">Active</Badge>
                      )}
                    </td>
                    <td>
                      {!s.revoked_at && (
                        <ConfirmAction
                          title="Mark access revoked"
                          description={`Mark ${s.shared_with}'s access as revoked? Remember to change the password afterwards.`}
                          confirmLabel="Mark revoked"
                          variant="primary"
                          action={revokeShare.bind(null, s.id)}
                          trigger={
                            <Button variant="ghost" size="sm">
                              <Undo2 className="h-3.5 w-3.5" /> Revoke
                            </Button>
                          }
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
