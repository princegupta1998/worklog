import "server-only";
import { z } from "zod";
import type { ActionResult } from "@/lib/types";

/** Trimmed string from FormData, or null when empty. */
export function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

export function fail(error: unknown): ActionResult<never> {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const path = issue?.path?.join(".");
    return { ok: false, error: path ? `${path}: ${issue.message}` : issue?.message ?? "Invalid input" };
  }
  if (error && typeof error === "object" && "message" in error) {
    return { ok: false, error: String((error as { message: unknown }).message) };
  }
  return { ok: false, error: "Something went wrong" };
}

export const uuid = z.uuid();
