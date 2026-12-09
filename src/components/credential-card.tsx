import Link from "next/link";
import { ExternalLink, KeyRound, Pencil, Share2, Undo2 } from "lucide-react";
import {
  deleteCredential,
  deleteShare,
  revealCredential,
  revokeShare,
  shareCredential,
  updateCredential,
} from "@/actions/credentials";
import { ConfirmAction, CopyButton, SecretReveal } from "@/components/client-bits";
import { CredentialFormDialog, ShareFormDialog } from "@/components/forms";
import { Badge, Button } from "@/components/ui";
import type { Credential, CredentialShare } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";

export function CredentialCard({
  credential: c,
  shares,
  website,
}: {
  credential: Credential;
  shares: CredentialShare[];
  website?: { id: string; name: string };
}) {
  const active = shares.filter((s) => !s.revoked_at);
  const rotatedAfterRevoke = (s: CredentialShare) => s.revoked_at && new Date(c.last_rotated_at) >= new Date(s.revoked_at);

  return (
    <div className="rounded-lg border border-zinc-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-indigo-600">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-zinc-900">
              {c.label} <span className="ml-1 text-xs font-normal text-zinc-500">{c.kind}</span>
            </p>
            {website && (
              <Link href={`/websites/${website.id}`} className="text-xs text-indigo-600 hover:underline">
                {website.name}
              </Link>
            )}
            {c.login_url && (
              <a href={c.login_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate text-xs text-zinc-500 hover:text-indigo-600">
                {c.login_url} <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
          </div>
        </div>
        <div className="flex items-center">
          <ShareFormDialog
            label={c.label}
            action={shareCredential.bind(null, c.id)}
            trigger={
              <Button variant="outline" size="sm">
                <Share2 className="h-3.5 w-3.5" /> Record share
              </Button>
            }
          />
          <CredentialFormDialog
            credential={c}
            action={updateCredential.bind(null, c.id)}
            trigger={
              <Button variant="ghost" size="icon" aria-label="Edit credential" title="Edit / change password">
                <Pencil className="h-3.5 w-3.5 text-zinc-500" />
              </Button>
            }
          />
          <ConfirmAction
            title="Delete credential"
            description={`Delete “${c.label}” and its share history? This can’t be undone.`}
            action={deleteCredential.bind(null, c.id)}
          />
        </div>
      </div>

      <div className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs text-zinc-500">Username</p>
          {c.username ? (
            <div className="flex items-center gap-1">
              <code className="truncate rounded bg-zinc-100 px-2 py-1 font-mono text-xs">{c.username}</code>
              <CopyButton value={c.username} label="Copy username" />
            </div>
          ) : (
            <span className="text-zinc-400">—</span>
          )}
        </div>
        <div>
          <p className="mb-1 text-xs text-zinc-500">Password · changed {formatDate(c.last_rotated_at)}</p>
          <SecretReveal reveal={revealCredential.bind(null, c.id)} />
        </div>
        {c.notes && <p className="whitespace-pre-wrap text-xs text-zinc-600 sm:col-span-2">{c.notes}</p>}
      </div>

      <div className="border-t border-zinc-100 px-4 py-3">
        <p className="mb-2 text-xs font-medium text-zinc-500">
          Shared with {active.length > 0 ? <Badge tone="amber">{active.length} active</Badge> : <span className="font-normal">nobody (currently)</span>}
        </p>
        {shares.length > 0 && (
          <ul className="space-y-1.5">
            {shares.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-zinc-50 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className={`font-medium ${s.revoked_at ? "text-zinc-400 line-through" : "text-zinc-800"}`}>{s.shared_with}</span>
                  {s.contact && <span className="text-zinc-500"> · {s.contact}</span>}
                  {s.channel && <span className="text-zinc-500"> · via {s.channel}</span>}
                  <span className="text-zinc-400"> · {formatDateTime(s.shared_at)}</span>
                  {s.purpose && <p className="mt-0.5 text-zinc-500">{s.purpose}</p>}
                  {s.revoked_at && (
                    <p className="mt-0.5 text-zinc-500">
                      Revoked {formatDateTime(s.revoked_at)}
                      {!rotatedAfterRevoke(s) && <span className="ml-1 font-medium text-amber-700">— password not changed since</span>}
                    </p>
                  )}
                </div>
                <div className="flex items-center">
                  {!s.revoked_at && (
                    <ConfirmAction
                      title="Mark access revoked"
                      description={`Mark ${s.shared_with}'s access as revoked? Remember to actually change the password afterwards — then update it here.`}
                      confirmLabel="Mark revoked"
                      variant="primary"
                      action={revokeShare.bind(null, s.id)}
                      trigger={
                        <Button variant="ghost" size="sm" title="Mark revoked">
                          <Undo2 className="h-3.5 w-3.5" /> Revoke
                        </Button>
                      }
                    />
                  )}
                  <ConfirmAction title="Delete share record" description="Delete this share record from history?" action={deleteShare.bind(null, s.id)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
