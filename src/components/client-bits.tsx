"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Eye, EyeOff, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { Modal } from "@/components/form-dialog";
import type { ActionResult, TaskStatus } from "@/lib/types";
import { STATUS_LABEL, TASK_STATUSES } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------
 * Copy to clipboard
 * ------------------------------------------------------------------ */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success("Copied to clipboard");
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

/* ------------------------------------------------------------------
 * Password field: fetches the decrypted secret on demand (each reveal
 * is written to the audit log), auto-hides after 30 seconds.
 * ------------------------------------------------------------------ */
export function SecretReveal({ reveal }: { reveal: () => Promise<ActionResult<string>> }) {
  const [secret, setSecret] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function load(then?: (s: string) => void) {
    startTransition(async () => {
      const res = await reveal();
      if (!res.ok) return void toast.error(res.error);
      const value = res.data ?? "";
      setSecret(value);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setSecret(null), 30_000);
      then?.(value);
    });
  }

  return (
    <div className="flex items-center gap-1">
      <code className="min-w-0 truncate rounded bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-800">
        {secret ?? "••••••••••"}
      </code>
      <Button
        variant="ghost"
        size="icon"
        aria-label={secret ? "Hide" : "Reveal"}
        title={secret ? "Hide" : "Reveal (logged)"}
        disabled={pending}
        onClick={() => (secret ? setSecret(null) : load())}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : secret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Copy password"
        title="Copy password (logged)"
        disabled={pending}
        onClick={() =>
          secret
            ? navigator.clipboard.writeText(secret).then(() => toast.success("Password copied"))
            : load((s) => navigator.clipboard.writeText(s).then(() => toast.success("Password copied")))
        }
      >
        <Copy className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Delete with confirmation
 * ------------------------------------------------------------------ */
export function ConfirmAction({
  action,
  title,
  description,
  confirmLabel = "Delete",
  redirectTo,
  trigger,
  variant = "danger",
}: {
  action: () => Promise<ActionResult<unknown>>;
  title: string;
  description: string;
  confirmLabel?: string;
  redirectTo?: string;
  trigger?: React.ReactNode;
  variant?: "danger" | "primary";
}) {
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={title}
      trigger={
        trigger ?? (
          <Button variant="ghost" size="icon" aria-label={title} title={title}>
            <Trash2 className="h-3.5 w-3.5 text-zinc-500" />
          </Button>
        )
      }
    >
      <p className="px-5 py-5 text-sm text-zinc-600">{description}</p>
      <div className="flex justify-end gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3">
        <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
        <Button
          variant={variant}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await action();
              if (!res.ok) return void toast.error(res.error);
              toast.success(res.message ?? "Done");
              setOpen(false);
              if (redirectTo) router.push(redirectTo);
              else router.refresh();
            })
          }
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------
 * Inline status changer for tasks
 * ------------------------------------------------------------------ */
const STATUS_SELECT_TONE: Record<TaskStatus, string> = {
  todo: "bg-zinc-100 text-zinc-700",
  in_progress: "bg-blue-50 text-blue-700",
  review: "bg-violet-50 text-violet-700",
  blocked: "bg-red-50 text-red-700",
  done: "bg-emerald-50 text-emerald-700",
};

export function StatusSelect({
  status,
  onChange,
}: {
  status: TaskStatus;
  onChange: (status: TaskStatus) => Promise<ActionResult<unknown>>;
}) {
  const [value, setValue] = React.useState(status);
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  React.useEffect(() => setValue(status), [status]);

  return (
    <select
      aria-label="Change status"
      value={value}
      disabled={pending}
      className={cn(
        "cursor-pointer rounded-full border-0 py-0.5 pl-2 pr-6 text-xs font-medium outline-none ring-1 ring-inset ring-black/5 focus:ring-2 focus:ring-indigo-500/40",
        STATUS_SELECT_TONE[value],
        pending && "opacity-60",
      )}
      onChange={(e) => {
        const next = e.target.value as TaskStatus;
        const prev = value;
        setValue(next);
        startTransition(async () => {
          const res = await onChange(next);
          if (!res.ok) {
            setValue(prev);
            toast.error(res.error);
          } else {
            toast.success(`Marked as ${STATUS_LABEL[next]}`);
            router.refresh();
          }
        });
      }}
    >
      {TASK_STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  );
}

/* ------------------------------------------------------------------
 * datetime-local that submits an ISO string with the browser's offset.
 * Why: the server (Vercel) runs in UTC, so a bare "2026-12-09T10:30"
 * would be read as 10:30 UTC = 4:00 PM IST. We convert in the browser.
 * ------------------------------------------------------------------ */
function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DateTimeInput({ name, defaultValue, id }: { name: string; defaultValue?: string | null; id?: string }) {
  const [local, setLocal] = React.useState(() => toLocalInput(defaultValue));
  const iso = local ? new Date(local).toISOString() : "";
  return (
    <div className="flex gap-2">
      <input id={id} type="datetime-local" className="input" value={local} onChange={(e) => setLocal(e.target.value)} />
      <Button variant="outline" size="sm" className="h-9" onClick={() => setLocal(toLocalInput(new Date().toISOString()))}>
        Now
      </Button>
      <input type="hidden" name={name} value={iso} />
    </div>
  );
}
