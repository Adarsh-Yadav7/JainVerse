import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/src/lib/supabase";

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const payload = (await error.context.json()) as { error?: string };
        if (payload?.error) throw new Error(payload.error);
      } catch (inner) {
        if (inner instanceof Error && inner.message && !inner.message.startsWith("JSON")) throw inner;
      }
    }
    throw new Error(error.message);
  }
  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}

function contentTypeForPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function uploadImage(bucket: "yatra-media" | "chat-files" | "organiser-docs", path: string, uri: string) {
  const response = await fetch(uri);
  const bytes = await response.arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: contentTypeForPath(path),
    upsert: true,
  });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeStorageFiles(
  bucket: "yatra-media" | "chat-files" | "organiser-docs",
  paths: string[],
) {
  const cleaned = paths.filter((p) => Boolean(p && p.trim()));
  if (cleaned.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(cleaned);
  if (error) throw new Error(error.message);
}
