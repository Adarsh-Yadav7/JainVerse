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

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/^data:[^;]+;base64,/, "").replace(/[\r\n\s=]/g, "");
  const outLen = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_CHARS.indexOf(clean[i] ?? "A");
    const b = B64_CHARS.indexOf(clean[i + 1] ?? "A");
    const c = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]!) : -1;
    const d = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]!) : -1;
    if (a < 0 || b < 0) break;
    bytes[p++] = (a << 2) | (b >> 4);
    if (c >= 0 && p < outLen) bytes[p++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0 && p < outLen) bytes[p++] = ((c & 3) << 6) | d;
  }
  return bytes.buffer;
}

export function detectImageExtension(asset: {
  uri: string;
  mimeType?: string | null;
  base64?: string | null;
}): "jpg" | "png" | "webp" {
  const b64 = asset.base64?.trim();
  if (b64) {
    if (b64.startsWith("iVBOR")) return "png";
    if (b64.startsWith("UklGR")) return "webp";
    if (b64.startsWith("/9j/")) return "jpg";
  }
  const mime = asset.mimeType?.toLowerCase() ?? "";
  const uri = asset.uri.toLowerCase().split("?")[0] ?? "";
  if (mime.includes("png") || uri.endsWith(".png")) return "png";
  if (mime.includes("webp") || uri.endsWith(".webp")) return "webp";
  return "jpg";
}

export function imageExtensionForAsset(asset: { uri: string; mimeType?: string | null }): "jpg" | "png" | "webp" {
  return detectImageExtension(asset);
}

function hasValidMediaMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 32) return false;
  const b = new Uint8Array(buffer, 0, 12);
  const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const isGif = b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
  const isWebp =
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  const isPdf = b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  return isJpeg || isPng || isGif || isWebp || isPdf;
}

function readLocalUriViaXhr(uri: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      if (xhr.status >= 400) {
        reject(new Error(`Could not read selected image (HTTP ${xhr.status})`));
        return;
      }
      if (xhr.response instanceof ArrayBuffer && xhr.response.byteLength > 0) {
        resolve(xhr.response);
      } else {
        reject(new Error("Empty image buffer"));
      }
    };
    xhr.onerror = () => reject(new Error("Could not read selected image file"));
    xhr.responseType = "arraybuffer";
    xhr.open("GET", uri, true);
    xhr.send(null);
  });
}

async function readUriAsArrayBuffer(uri: string): Promise<ArrayBuffer> {
  try {
    const buffer = await readLocalUriViaXhr(uri);
    if (hasValidMediaMagicBytes(buffer)) return buffer;
  } catch {
    // Fall through to fetch() if XHR fails for this URI scheme.
  }

  const response = await fetch(uri);
  if (!response.ok && !uri.startsWith("file://") && !uri.startsWith("content://")) {
    throw new Error(`Could not read selected image (HTTP ${response.status}).`);
  }
  const bytes = await response.arrayBuffer();
  if (!hasValidMediaMagicBytes(bytes)) {
    throw new Error("Selected file could not be read as a valid image. Please pick another image.");
  }
  return bytes;
}

export type StorageBucket = "yatra-media" | "chat-files" | "organiser-docs" | "payment-proofs";

export async function uploadImage(
  bucket: StorageBucket,
  path: string,
  uri: string,
  options?: { base64?: string | null },
) {
  const bytes = options?.base64?.trim()
    ? decodeBase64ToArrayBuffer(options.base64)
    : await readUriAsArrayBuffer(uri);
  if (!hasValidMediaMagicBytes(bytes)) {
    throw new Error("Selected file could not be read as a valid image. Please pick another image.");
  }
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: contentTypeForPath(path),
    upsert: true,
  });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeStorageFiles(
  bucket: StorageBucket,
  paths: string[],
) {
  const cleaned = paths.filter((p) => Boolean(p && p.trim()));
  if (cleaned.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(cleaned);
  if (error) throw new Error(error.message);
}
