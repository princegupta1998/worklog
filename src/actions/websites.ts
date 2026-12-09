"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { logActivity } from "@/lib/activity";
import { WEBSITE_STATUSES, type ActionResult } from "@/lib/types";
import { normalizeUrl } from "@/lib/utils";
import { fail, str, uuid } from "./helpers";

const websiteSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  url: z.url("Enter a valid URL").nullable(),
  client: z.string().max(200).nullable(),
  platform: z.string().max(100).nullable(),
  hosting: z.string().max(100).nullable(),
  status: z.enum(WEBSITE_STATUSES),
  notes: z.string().max(20000).nullable(),
});

function parseWebsite(fd: FormData) {
  return websiteSchema.parse({
    name: str(fd, "name") ?? "",
    url: normalizeUrl(str(fd, "url")),
    client: str(fd, "client"),
    platform: str(fd, "platform"),
    hosting: str(fd, "hosting"),
    status: str(fd, "status") ?? "active",
    notes: str(fd, "notes"),
  });
}

export async function createWebsite(fd: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase } = await requireUser();
    const input = parseWebsite(fd);
    const { data, error } = await supabase.from("websites").insert(input).select("id").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "website", entity_id: data.id, action: "created", summary: `Added website ${input.name}` });
    revalidatePath("/", "layout");
    return { ok: true, data: { id: data.id }, message: "Website added" };
  } catch (e) {
    return fail(e);
  }
}

export async function updateWebsite(id: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const input = parseWebsite(fd);
    const { error } = await supabase.from("websites").update(input).eq("id", id);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "website", entity_id: id, action: "updated", summary: `Updated website ${input.name}` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Website updated" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteWebsite(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data: w } = await supabase.from("websites").select("name").eq("id", id).single();
    const { error } = await supabase.from("websites").delete().eq("id", id);
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "website",
      entity_id: id,
      action: "deleted",
      summary: `Deleted website ${w?.name ?? id} (its credentials were removed; tasks were kept)`,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Website deleted" };
  } catch (e) {
    return fail(e);
  }
}
