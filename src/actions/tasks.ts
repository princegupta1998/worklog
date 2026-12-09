"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { logActivity } from "@/lib/activity";
import { STATUS_LABEL, TASK_PRIORITIES, TASK_STATUSES, type ActionResult, type TaskStatus } from "@/lib/types";
import { parseDuration } from "@/lib/utils";
import { fail, str, uuid } from "./helpers";

const taskSchema = z.object({
  title: z.string().min(1, "Title is required").max(300),
  description: z.string().max(20000).nullable(),
  website_id: uuid.nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  category: z.string().max(100).nullable(),
  source: z.string().max(100).nullable(),
  tags: z.array(z.string().max(40)).max(20),
  started_at: z.iso.datetime({ offset: true }).nullable(),
  due_date: z.iso.date().nullable(),
  estimated_minutes: z.number().int().min(0).max(100000).nullable(),
});

function parseTask(fd: FormData) {
  const estimated = str(fd, "estimated");
  const estimated_minutes = estimated ? parseDuration(estimated) : null;
  if (estimated && estimated_minutes === null) throw new Error('Estimate: use a format like "2h", "1h 30m" or "90"');

  return taskSchema.parse({
    title: str(fd, "title") ?? "",
    description: str(fd, "description"),
    website_id: str(fd, "website_id"),
    status: str(fd, "status") ?? "todo",
    priority: str(fd, "priority") ?? "medium",
    category: str(fd, "category"),
    source: str(fd, "source"),
    tags: (str(fd, "tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    started_at: str(fd, "started_at"),
    due_date: str(fd, "due_date"),
    estimated_minutes,
  });
}

export async function createTask(fd: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase } = await requireUser();
    const input = parseTask(fd);

    const spentRaw = str(fd, "time_spent");
    const spent = spentRaw ? parseDuration(spentRaw) : null;
    if (spentRaw && !spent) throw new Error('Time spent: use a format like "2h", "1h 30m" or "90"');

    const { data, error } = await supabase
      .from("tasks")
      .insert({ ...input, started_at: input.started_at ?? new Date().toISOString() })
      .select("id")
      .single();
    if (error) throw error;

    if (spent) {
      const { error: teError } = await supabase.from("time_entries").insert({
        task_id: data.id,
        minutes: spent,
        work_date: str(fd, "work_date") ?? undefined,
      });
      if (teError) throw teError;
    }

    await logActivity(supabase, { entity_type: "task", entity_id: data.id, action: "created", summary: `Created task “${input.title}”` });
    revalidatePath("/", "layout");
    return { ok: true, data: { id: data.id }, message: "Task created" };
  } catch (e) {
    return fail(e);
  }
}

export async function updateTask(id: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const input = parseTask(fd);

    const { data: before } = await supabase.from("tasks").select("status").eq("id", id).single();
    const { error } = await supabase.from("tasks").update(input).eq("id", id);
    if (error) throw error;

    const statusChanged = before && before.status !== input.status;
    await logActivity(supabase, {
      entity_type: "task",
      entity_id: id,
      action: statusChanged ? "status_changed" : "updated",
      summary: statusChanged
        ? `“${input.title}” → ${STATUS_LABEL[input.status]}`
        : `Updated task “${input.title}”`,
      meta: statusChanged ? { from: before.status, to: input.status } : {},
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Task updated" };
  } catch (e) {
    return fail(e);
  }
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<ActionResult> {
  try {
    uuid.parse(id);
    z.enum(TASK_STATUSES).parse(status);
    const { supabase } = await requireUser();
    const { data: before } = await supabase.from("tasks").select("status, title").eq("id", id).single();
    const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "task",
      entity_id: id,
      action: "status_changed",
      summary: `“${before?.title ?? "Task"}” → ${STATUS_LABEL[status]}`,
      meta: { from: before?.status, to: status },
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function duplicateTask(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data: t, error } = await supabase
      .from("tasks")
      .select("website_id, title, description, priority, category, source, tags, estimated_minutes")
      .eq("id", id)
      .single();
    if (error) throw error;
    const { data, error: insErr } = await supabase
      .from("tasks")
      .insert({ ...t, title: `${t.title} (copy)`, status: "todo" })
      .select("id")
      .single();
    if (insErr) throw insErr;
    await logActivity(supabase, { entity_type: "task", entity_id: data.id, action: "created", summary: `Duplicated task “${t.title}”` });
    revalidatePath("/", "layout");
    return { ok: true, data: { id: data.id }, message: "Task duplicated" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTask(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data: t } = await supabase.from("tasks").select("title").eq("id", id).single();
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "task", entity_id: id, action: "deleted", summary: `Deleted task “${t?.title ?? id}”` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Task deleted" };
  } catch (e) {
    return fail(e);
  }
}

/* ----------------------------- Time entries ----------------------------- */

export async function addTimeEntry(taskId: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(taskId);
    const { supabase } = await requireUser();
    const raw = str(fd, "duration") ?? "";
    const minutes = parseDuration(raw);
    if (!minutes) throw new Error('Duration: use a format like "2h", "1h 30m", "1:30" or "90"');
    const input = z
      .object({ work_date: z.iso.date(), minutes: z.number().int().min(1).max(1440), note: z.string().max(1000).nullable() })
      .parse({ work_date: str(fd, "work_date"), minutes, note: str(fd, "note") });

    const { data, error } = await supabase.from("time_entries").insert({ task_id: taskId, ...input }).select("id").single();
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "time_entry",
      entity_id: data.id,
      action: "created",
      summary: `Logged ${raw} on task`,
      meta: { task_id: taskId, minutes },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Time logged" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTimeEntry(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { error } = await supabase.from("time_entries").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true, message: "Time entry removed" };
  } catch (e) {
    return fail(e);
  }
}
