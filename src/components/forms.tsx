"use client";

import * as React from "react";
import { FormDialog } from "@/components/form-dialog";
import { DateTimeInput } from "@/components/client-bits";
import { Field, Input, Select, Textarea } from "@/components/ui";
import {
  CATEGORY_SUGGESTIONS,
  CREDENTIAL_KINDS,
  PRIORITY_LABEL,
  SHARE_CHANNELS,
  SOURCE_SUGGESTIONS,
  STATUS_LABEL,
  TASK_PRIORITIES,
  TASK_STATUSES,
  WEBSITE_STATUSES,
  type ActionResult,
  type Credential,
  type Task,
  type Website,
} from "@/lib/types";
import { formatMinutes, todayISO } from "@/lib/utils";

type Action = (fd: FormData) => Promise<ActionResult<unknown>>;

function Suggestions({ id, items }: { id: string; items: string[] }) {
  return (
    <datalist id={id}>
      {items.map((i) => (
        <option key={i} value={i} />
      ))}
    </datalist>
  );
}

/* ================================ Task ================================ */
export function TaskFormDialog({
  trigger,
  action,
  websites,
  task,
  defaultWebsiteId,
  categories = [],
  sources = [],
}: {
  trigger: React.ReactNode;
  action: Action;
  websites: Pick<Website, "id" | "name">[];
  task?: Task;
  defaultWebsiteId?: string;
  categories?: string[];
  sources?: string[];
}) {
  const isEdit = !!task;
  const allCategories = Array.from(new Set([...CATEGORY_SUGGESTIONS, ...categories]));
  const allSources = Array.from(new Set([...SOURCE_SUGGESTIONS, ...sources]));

  return (
    <FormDialog
      trigger={trigger}
      title={isEdit ? "Edit task" : "New task"}
      description={isEdit ? undefined : "Record what you're working on."}
      action={action}
      submitLabel={isEdit ? "Save changes" : "Create task"}
      wide
    >
      <Field label="Title *" htmlFor="t-title">
        <Input id="t-title" name="title" required maxLength={300} defaultValue={task?.title} placeholder="e.g. Redesign search popup" autoFocus />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Website" htmlFor="t-website">
          <Select id="t-website" name="website_id" defaultValue={task?.website_id ?? defaultWebsiteId ?? ""}>
            <option value="">— No website —</option>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="t-category">
          <Input id="t-category" name="category" list="category-list" defaultValue={task?.category ?? ""} placeholder="Bug fix, New feature…" />
          <Suggestions id="category-list" items={allCategories} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Status" htmlFor="t-status">
          <Select id="t-status" name="status" defaultValue={task?.status ?? "in_progress"}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="t-priority">
          <Select id="t-priority" name="priority" defaultValue={task?.priority ?? "medium"}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Source" htmlFor="t-source">
          <Input id="t-source" name="source" list="source-list" defaultValue={task?.source ?? ""} placeholder="Job / Freelance" />
          <Suggestions id="source-list" items={allSources} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Started at" htmlFor="t-started">
          <DateTimeInput id="t-started" name="started_at" defaultValue={task?.started_at ?? (isEdit ? null : new Date().toISOString())} />
        </Field>
        <Field label="Due date" htmlFor="t-due">
          <Input id="t-due" type="date" name="due_date" defaultValue={task?.due_date ?? ""} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Estimate" htmlFor="t-est" hint='e.g. "2h", "1h 30m", "90"'>
          <Input id="t-est" name="estimated" defaultValue={task?.estimated_minutes ? formatMinutes(task.estimated_minutes) : ""} placeholder="2h" />
        </Field>
        {!isEdit ? (
          <Field label="Time already spent" htmlFor="t-spent" hint="Optional — logs a time entry for today">
            <Input id="t-spent" name="time_spent" placeholder="45m" />
            <input type="hidden" name="work_date" value={todayISO()} />
          </Field>
        ) : (
          <Field label="Tags" htmlFor="t-tags" hint="Comma separated">
            <Input id="t-tags" name="tags" defaultValue={task?.tags.join(", ")} placeholder="elementor, css" />
          </Field>
        )}
      </div>

      {!isEdit && (
        <Field label="Tags" htmlFor="t-tags" hint="Comma separated">
          <Input id="t-tags" name="tags" placeholder="elementor, css, urgent-fix" />
        </Field>
      )}

      <Field label="Description / notes" htmlFor="t-desc" hint="What was done, links, decisions — useful when you look back later.">
        <Textarea id="t-desc" name="description" rows={5} defaultValue={task?.description ?? ""} />
      </Field>
    </FormDialog>
  );
}

/* ================================ Website ================================ */
export function WebsiteFormDialog({
  trigger,
  action,
  website,
}: {
  trigger: React.ReactNode;
  action: Action;
  website?: Website;
}) {
  return (
    <FormDialog trigger={trigger} title={website ? "Edit website" : "Add website"} action={action} submitLabel={website ? "Save changes" : "Add website"} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *" htmlFor="w-name">
          <Input id="w-name" name="name" required defaultValue={website?.name} placeholder="Cape Guide" autoFocus />
        </Field>
        <Field label="URL" htmlFor="w-url">
          <Input id="w-url" name="url" defaultValue={website?.url ?? ""} placeholder="capeguide.com" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client / company" htmlFor="w-client">
          <Input id="w-client" name="client" defaultValue={website?.client ?? ""} />
        </Field>
        <Field label="Status" htmlFor="w-status">
          <Select id="w-status" name="status" defaultValue={website?.status ?? "active"}>
            {WEBSITE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Platform" htmlFor="w-platform">
          <Input id="w-platform" name="platform" list="platform-list" defaultValue={website?.platform ?? ""} placeholder="WordPress + Elementor Pro" />
          <Suggestions id="platform-list" items={["WordPress", "WordPress + Elementor Pro", "WooCommerce", "Shopify", "Next.js", "React", "Static HTML"]} />
        </Field>
        <Field label="Hosting" htmlFor="w-hosting">
          <Input id="w-hosting" name="hosting" list="hosting-list" defaultValue={website?.hosting ?? ""} placeholder="RunCloud" />
          <Suggestions id="hosting-list" items={["RunCloud", "Hostinger", "SiteGround", "Cloudways", "Kinsta", "WP Engine", "Vercel", "Shopify"]} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="w-notes">
        <Textarea id="w-notes" name="notes" rows={4} defaultValue={website?.notes ?? ""} />
      </Field>
    </FormDialog>
  );
}

/* ================================ Credential ================================ */
export function CredentialFormDialog({
  trigger,
  action,
  credential,
  websites,
}: {
  trigger: React.ReactNode;
  action: Action;
  credential?: Credential;
  /** When provided, shows a website picker (used on the vault page). */
  websites?: Pick<Website, "id" | "name">[];
}) {
  const [show, setShow] = React.useState(false);
  return (
    <FormDialog
      trigger={trigger}
      title={credential ? "Edit credential" : "Add credential"}
      description="Passwords are encrypted (AES-256-GCM) before they're stored."
      action={action}
      submitLabel={credential ? "Save changes" : "Save credential"}
    >
      {websites && (
        <Field label="Website *" htmlFor="c-website">
          <Select id="c-website" name="website_id" required defaultValue="">
            <option value="" disabled>
              Choose a website…
            </option>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Label *" htmlFor="c-label">
          <Input id="c-label" name="label" required defaultValue={credential?.label} placeholder="WP Admin" autoFocus />
        </Field>
        <Field label="Type" htmlFor="c-kind">
          <Select id="c-kind" name="kind" defaultValue={credential?.kind ?? "WP Admin"}>
            {CREDENTIAL_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Login URL" htmlFor="c-url">
        <Input id="c-url" name="login_url" defaultValue={credential?.login_url ?? ""} placeholder="example.com/wp-admin" />
      </Field>
      <Field label="Username / email" htmlFor="c-user">
        <Input id="c-user" name="username" autoComplete="off" defaultValue={credential?.username ?? ""} />
      </Field>
      <Field
        label={credential ? "New password (leave blank to keep current)" : "Password / secret *"}
        htmlFor="c-secret"
      >
        <div className="flex gap-2">
          <Input id="c-secret" name="secret" type={show ? "text" : "password"} autoComplete="new-password" required={!credential} />
          <button type="button" className="text-xs font-medium text-indigo-600 hover:underline" onClick={() => setShow((s) => !s)}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      <Field label="Notes" htmlFor="c-notes" hint="2FA method, recovery info, IP whitelist, etc.">
        <Textarea id="c-notes" name="notes" rows={3} defaultValue={credential?.notes ?? ""} />
      </Field>
    </FormDialog>
  );
}

/* ================================ Share ================================ */
export function ShareFormDialog({ trigger, action, label }: { trigger: React.ReactNode; action: Action; label: string }) {
  return (
    <FormDialog trigger={trigger} title="Record a share" description={`Who did you give “${label}” to?`} action={action} submitLabel="Record share">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Shared with *" htmlFor="s-with">
          <Input id="s-with" name="shared_with" required placeholder="Person's name" autoFocus />
        </Field>
        <Field label="Contact" htmlFor="s-contact">
          <Input id="s-contact" name="contact" placeholder="Email / phone / @slack" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Shared via" htmlFor="s-channel">
          <Select id="s-channel" name="channel" defaultValue="Slack">
            {SHARE_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="When" htmlFor="s-when">
          <DateTimeInput id="s-when" name="shared_at" defaultValue={new Date().toISOString()} />
        </Field>
      </div>
      <Field label="Purpose" htmlFor="s-purpose">
        <Textarea id="s-purpose" name="purpose" rows={2} placeholder="e.g. Content team needs to publish posts" />
      </Field>
    </FormDialog>
  );
}

/* ================================ Time entry ================================ */
export function TimeEntryDialog({ trigger, action }: { trigger: React.ReactNode; action: Action }) {
  return (
    <FormDialog trigger={trigger} title="Log time" action={action} submitLabel="Log time">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Duration *" htmlFor="te-dur" hint='"2h", "1h 30m", "1:30", "45"'>
          <Input id="te-dur" name="duration" required placeholder="1h 30m" autoFocus />
        </Field>
        <Field label="Date *" htmlFor="te-date">
          <Input id="te-date" type="date" name="work_date" required defaultValue={todayISO()} />
        </Field>
      </div>
      <Field label="What did you do?" htmlFor="te-note">
        <Textarea id="te-note" name="note" rows={3} />
      </Field>
    </FormDialog>
  );
}
