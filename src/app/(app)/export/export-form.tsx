"use client";

import * as React from "react";
import { AlertTriangle, Download } from "lucide-react";
import { Button, Card, Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "all", label: "Full work record", desc: "Every sheet in one workbook: tasks, time log, websites, credentials (no passwords), shares, activity." },
  { value: "tasks", label: "Tasks", desc: "Task, website, status, dates, time spent, description." },
  { value: "time", label: "Time log", desc: "Every time entry with date, task, website and hours — with a total." },
  { value: "websites", label: "Websites", desc: "Site list with client, platform, hosting and task counts." },
  { value: "credentials", label: "Credentials", desc: "Logins per website. Passwords excluded unless you opt in." },
  { value: "shares", label: "Share log", desc: "Who you shared which credential with, when, how — and revocations." },
  { value: "activity", label: "Activity log", desc: "The full audit trail." },
] as const;

export function ExportForm() {
  const [type, setType] = React.useState<string>("all");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [passwords, setPasswords] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);

  const usesDates = ["all", "tasks", "time", "activity"].includes(type);
  const canPasswords = type === "credentials";

  const params = new URLSearchParams({ type });
  if (usesDates && from) params.set("from", from);
  if (usesDates && to) params.set("to", to);
  if (canPasswords && passwords && confirm) {
    params.set("passwords", "1");
    params.set("confirm", "1");
  }
  const blocked = canPasswords && passwords && !confirm;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:col-span-2">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => setType(o.value)}
            className={cn(
              "rounded-lg border bg-white p-4 text-left shadow-xs transition",
              type === o.value ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-zinc-200 hover:border-zinc-300",
            )}
          >
            <p className="text-sm font-semibold text-zinc-900">{o.label}</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">{o.desc}</p>
          </button>
        ))}
      </div>

      <Card className="h-fit space-y-4 p-5">
        <p className="text-sm font-semibold">Options</p>
        {usesDates ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" htmlFor="ex-from">
              <Input id="ex-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To" htmlFor="ex-to">
              <Input id="ex-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
            <p className="col-span-2 text-xs text-zinc-500">Leave empty for all time. Tasks are filtered by start date.</p>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">No date filter for this export.</p>
        )}

        {canPasswords && (
          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
            <label className="flex items-start gap-2 text-sm text-amber-900">
              <input type="checkbox" className="mt-0.5" checked={passwords} onChange={(e) => setPasswords(e.target.checked)} />
              Include plain-text passwords
            </label>
            {passwords && (
              <>
                <p className="flex gap-1.5 text-xs text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  The file will contain every password unencrypted. Store it somewhere safe and delete it when done. This export is recorded in the
                  activity log.
                </p>
                <label className="flex items-start gap-2 text-xs font-medium text-amber-900">
                  <input type="checkbox" className="mt-0.5" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />I understand
                </label>
              </>
            )}
          </div>
        )}

        {blocked ? (
          <Button className="w-full" disabled>
            <Download className="h-4 w-4" /> Download .xlsx
          </Button>
        ) : (
          <a
            href={`/api/export?${params}`}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-indigo-600 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <Download className="h-4 w-4" /> Download .xlsx
          </a>
        )}
        <p className="text-xs text-zinc-500">Tip: the Export button on the Tasks page exports exactly what your current filters show.</p>
      </Card>
    </div>
  );
}
