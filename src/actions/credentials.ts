"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { logActivity } from "@/lib/activity";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import type { ActionResult } from "@/lib/types";
import { normalizeUrl } from "@/lib/utils";
import { fail, str, uuid } from "./helpers";

const credentialSchema = z.object({
  label: z.string().min(1, "Label is required").max(200),
  kind: z.string().min(1).max(100),
  login_url: z.url("Enter a valid login URL").nullable(),
  username: z.string().max(500).nullable(),
  notes: z.string().max(5000).nullable(),
});

function parseCredential(fd: FormData) {
  return credentialSchema.parse({
    label: str(fd, "label") ?? "",
    kind: str(fd, "kind") ?? "Other",
    login_url: normalizeUrl(str(fd, "login_url")),
    username: str(fd, "username"),
    notes: str(fd, "notes"),
  });
}

// Passwords are read raw (not trimmed) — leading/trailing spaces can be real.
function rawSecret(fd: FormData): string | null {
  const v = fd.get("secret");
  return typeof v === "string" && v.length ? v : null;
}

export async function createCredential(websiteId: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(websiteId);
    const { supabase } = await requireUser();
    const input = parseCredential(fd);
    const secret = rawSecret(fd);
    if (!secret) throw new Error("Password / secret is required");

    const { data, error } = await supabase
      .from("credentials")
      .insert({ ...input, website_id: websiteId, secret_ciphertext: encryptSecret(secret) })
      .select("id")
      .single();
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "credential",
      entity_id: data.id,
      action: "created",
      summary: `Saved credential “${input.label}”`,
      meta: { website_id: websiteId },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Credential saved (encrypted)" };
  } catch (e) {
    return fail(e);
  }
}

export async function updateCredential(id: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const input = parseCredential(fd);
    const secret = rawSecret(fd);

    const patch: Record<string, unknown> = { ...input };
    if (secret) {
      patch.secret_ciphertext = encryptSecret(secret);
      patch.last_rotated_at = new Date().toISOString();
    }
    const { error } = await supabase.from("credentials").update(patch).eq("id", id);
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "credential",
      entity_id: id,
      action: secret ? "rotated" : "updated",
      summary: secret ? `Changed password for “${input.label}”` : `Updated credential “${input.label}”`,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: secret ? "Password updated" : "Credential updated" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCredential(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data: c } = await supabase.from("credentials").select("label").eq("id", id).single();
    const { error } = await supabase.from("credentials").delete().eq("id", id);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "credential", entity_id: id, action: "deleted", summary: `Deleted credential “${c?.label ?? id}”` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Credential deleted" };
  } catch (e) {
    return fail(e);
  }
}

/** Decrypts one secret on demand and records that it was viewed. */
export async function revealCredential(id: string): Promise<ActionResult<string>> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data, error } = await supabase.from("credentials").select("label, secret_ciphertext").eq("id", id).single();
    if (error) throw error;
    const secret = decryptSecret(data.secret_ciphertext);
    await logActivity(supabase, { entity_type: "credential", entity_id: id, action: "revealed", summary: `Viewed password for “${data.label}”` });
    return { ok: true, data: secret };
  } catch (e) {
    return fail(e);
  }
}

/* ----------------------------- Sharing ----------------------------- */

const shareSchema = z.object({
  shared_with: z.string().min(1, "Who did you share it with?").max(200),
  contact: z.string().max(200).nullable(),
  channel: z.string().max(100).nullable(),
  purpose: z.string().max(1000).nullable(),
  shared_at: z.iso.datetime({ offset: true }),
});

export async function shareCredential(credentialId: string, fd: FormData): Promise<ActionResult> {
  try {
    uuid.parse(credentialId);
    const { supabase } = await requireUser();
    const input = shareSchema.parse({
      shared_with: str(fd, "shared_with") ?? "",
      contact: str(fd, "contact"),
      channel: str(fd, "channel"),
      purpose: str(fd, "purpose"),
      shared_at: str(fd, "shared_at") ?? new Date().toISOString(),
    });
    const { data: c } = await supabase.from("credentials").select("label").eq("id", credentialId).single();
    const { data, error } = await supabase
      .from("credential_shares")
      .insert({ ...input, credential_id: credentialId })
      .select("id")
      .single();
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "share",
      entity_id: data.id,
      action: "shared",
      summary: `Shared “${c?.label ?? "credential"}” with ${input.shared_with}${input.channel ? ` via ${input.channel}` : ""}`,
      meta: { credential_id: credentialId },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Share recorded" };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeShare(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { data: s, error } = await supabase
      .from("credential_shares")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .select("shared_with, credentials(label)")
      .single();
    if (error) throw error;
    const label = (s.credentials as unknown as { label: string } | null)?.label ?? "credential";
    await logActivity(supabase, {
      entity_type: "share",
      entity_id: id,
      action: "revoked",
      summary: `Marked access revoked for ${s.shared_with} on “${label}”`,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Marked as revoked — remember to change the password" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteShare(id: string): Promise<ActionResult> {
  try {
    uuid.parse(id);
    const { supabase } = await requireUser();
    const { error } = await supabase.from("credential_shares").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true, message: "Share record deleted" };
  } catch (e) {
    return fail(e);
  }
}

/** Used from the vault page, where the website is chosen in the form. */
export async function createCredentialWithWebsite(fd: FormData): Promise<ActionResult> {
  const websiteId = str(fd, "website_id");
  if (!websiteId) return { ok: false, error: "Choose a website" };
  return createCredential(websiteId, fd);
}
