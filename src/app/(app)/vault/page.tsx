import type { Metadata } from "next";
import { Plus, Search, ShieldCheck } from "lucide-react";
import { createCredentialWithWebsite } from "@/actions/credentials";
import { CredentialCard } from "@/components/credential-card";
import { FilterForm } from "@/components/filter-form";
import { CredentialFormDialog } from "@/components/forms";
import { Button, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import type { SearchParams } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { CREDENTIAL_KINDS, type Credential, type CredentialShare } from "@/lib/types";
import { escapeFilter } from "@/lib/utils";

export const metadata: Metadata = { title: "Credential vault" };

type Row = Credential & { website: { id: string; name: string } | null };

export default async function VaultPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const kind = typeof sp.kind === "string" ? sp.kind : "";
  const website = typeof sp.website === "string" ? sp.website : "";
  const { supabase } = await requireUser();

  let query = supabase
    .from("credentials")
    .select("id, website_id, label, kind, login_url, username, notes, last_rotated_at, created_at, updated_at, website:websites(id, name)")
    .order("label");
  if (q) {
    const s = escapeFilter(q);
    query = query.or(`label.ilike.%${s}%,username.ilike.%${s}%,login_url.ilike.%${s}%,notes.ilike.%${s}%`);
  }
  if (kind) query = query.eq("kind", kind);
  if (website) query = query.eq("website_id", website);

  const [{ data, error }, websitesRes] = await Promise.all([query, supabase.from("websites").select("id, name").order("name")]);
  const creds = ((data ?? []) as unknown as Row[]).sort((a, b) =>
    (a.website?.name ?? "").localeCompare(b.website?.name ?? "") || a.label.localeCompare(b.label),
  );

  const { data: sharesData } = creds.length
    ? await supabase.from("credential_shares").select("*").in("credential_id", creds.map((c) => c.id)).order("shared_at", { ascending: false })
    : { data: [] };
  const shares = (sharesData ?? []) as CredentialShare[];

  return (
    <>
      <PageHeader
        title="Credential vault"
        description="All saved logins across your websites."
        actions={
          <CredentialFormDialog
            websites={websitesRes.data ?? []}
            action={createCredentialWithWebsite}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> Add credential
              </Button>
            }
          />
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Passwords are encrypted with AES-256-GCM using a key that only exists in your server environment. They are decrypted only when you click
          reveal or copy, and every reveal is recorded in the activity log.
        </p>
      </div>

      <FilterForm className="mb-4 grid gap-2 rounded-lg border border-zinc-200 bg-white p-3 shadow-xs sm:grid-cols-[2fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={q} placeholder="Search label, username, URL… (Enter)" className="pl-8" />
        </div>
        <Select name="website" defaultValue={website} aria-label="Website">
          <option value="">All websites</option>
          {(websitesRes.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
        <Select name="kind" defaultValue={kind} aria-label="Type">
          <option value="">All types</option>
          {CREDENTIAL_KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </FilterForm>

      {error ? (
        <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">Couldn’t load credentials: {error.message}</p>
      ) : creds.length === 0 ? (
        <EmptyState title="No credentials found" description="Add a credential here or from a website’s page." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {creds.map((c) => (
            <CredentialCard key={c.id} credential={c} website={c.website ?? undefined} shares={shares.filter((s) => s.credential_id === c.id)} />
          ))}
        </div>
      )}
    </>
  );
}
