import { FunctionsHttpError } from "@supabase/supabase-js";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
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

export type ImageUploadPreset =
  | "avatar"
  | "logo"
  | "qr"
  | "cover"
  | "gallery"
  | "chat"
  | "proof"
  | "default";

const IMAGE_PRESETS: Record<ImageUploadPreset, { maxDimension: number; compress: number }> = {
  avatar: { maxDimension: 720, compress: 0.8 },
  logo: { maxDimension: 720, compress: 0.82 },
  qr: { maxDimension: 1024, compress: 0.9 },
  cover: { maxDimension: 1440, compress: 0.78 },
  gallery: { maxDimension: 1440, compress: 0.78 },
  chat: { maxDimension: 1440, compress: 0.78 },
  proof: { maxDimension: 1440, compress: 0.8 },
  default: { maxDimension: 1440, compress: 0.78 },
};

export type PickedImageInput = {
  uri: string;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  base64?: string | null;
};

export type PreparedImage = {
  uri: string;
  base64: string | null;
  ext: "jpg" | "png" | "webp";
  mimeType: string;
  width?: number;
  height?: number;
};

function contentTypeForPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64
    .replace(/^data:[^;]+;base64,/, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/[\r\n\s=]/g, "");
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

export function imageExtensionForAsset(asset: {
  uri: string;
  mimeType?: string | null;
}): "jpg" | "png" | "webp" {
  return detectImageExtension(asset);
}

function isIsoBmffImage(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  if (b[4] !== 0x66 || b[5] !== 0x74 || b[6] !== 0x79 || b[7] !== 0x70) return false;
  const brand = String.fromCharCode(b[8] ?? 0, b[9] ?? 0, b[10] ?? 0, b[11] ?? 0).toLowerCase();
  return (
    brand === "heic" ||
    brand === "heix" ||
    brand === "hevc" ||
    brand === "hevx" ||
    brand === "mif1" ||
    brand === "msf1" ||
    brand === "avif" ||
    brand === "avis"
  );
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
  return isJpeg || isPng || isGif || isWebp || isPdf || isIsoBmffImage(b);
}

function detectContentTypeFromBytes(buffer: ArrayBuffer, path: string): string {
  if (buffer.byteLength >= 12) {
    const b = new Uint8Array(buffer, 0, 12);
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif";
    if (
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
    ) {
      return "image/webp";
    }
    if (isIsoBmffImage(b)) {
      const brand = String.fromCharCode(b[8] ?? 0, b[9] ?? 0, b[10] ?? 0, b[11] ?? 0).toLowerCase();
      return brand === "avif" || brand === "avis" ? "image/avif" : "image/heic";
    }
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  }
  return contentTypeForPath(path);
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
  if (uri.startsWith("data:")) {
    const buffer = decodeBase64ToArrayBuffer(uri);
    if (hasValidMediaMagicBytes(buffer)) return buffer;
  }

  // Native File API reliably reads file:// and Android content:// URIs on SDK 57+.
  try {
    const buffer = await new File(uri).arrayBuffer();
    if (hasValidMediaMagicBytes(buffer)) return buffer;
  } catch {
    // Fall through to XHR / fetch.
  }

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

async function manipulateToJpeg(
  sourceUri: string,
  width: number | null | undefined,
  height: number | null | undefined,
  maxDimension: number,
  compress: number,
) {
  if (width && height && width > 0 && height > 0) {
    const ctx = ImageManipulator.manipulate(sourceUri);
    if (Math.max(width, height) > maxDimension) {
      ctx.resize(width >= height ? { width: maxDimension } : { height: maxDimension });
    }
    const rendered = await ctx.renderAsync();
    return rendered.saveAsync({
      compress,
      format: SaveFormat.JPEG,
      base64: true,
    });
  }

  const initialRef = await ImageManipulator.manipulate(sourceUri).renderAsync();
  let finalRef = initialRef;
  if (Math.max(initialRef.width, initialRef.height) > maxDimension) {
    const resizedCtx = ImageManipulator.manipulate(initialRef);
    resizedCtx.resize(
      initialRef.width >= initialRef.height
        ? { width: maxDimension }
        : { height: maxDimension },
    );
    finalRef = await resizedCtx.renderAsync();
  }
  return finalRef.saveAsync({
    compress,
    format: SaveFormat.JPEG,
    base64: true,
  });
}

/**
 * Resizes oversized images proportionally and compresses them to fast-loading JPEG
 * before upload, converting HEIC/HEIF/PNG/WebP assets reliably on iOS & Android.
 */
export async function prepareImageForUpload(
  asset: PickedImageInput,
  preset: ImageUploadPreset = "default",
): Promise<PreparedImage> {
  const { maxDimension, compress } = IMAGE_PRESETS[preset];
  const candidateUri =
    asset.uri?.trim() ||
    (asset.base64?.trim()
      ? `data:${asset.mimeType || "image/jpeg"};base64,${asset.base64.trim()}`
      : "");

  if (candidateUri) {
    try {
      const saved = await manipulateToJpeg(
        candidateUri,
        asset.width,
        asset.height,
        maxDimension,
        compress,
      );
      if (saved.base64 && saved.base64.length > 0) {
        return {
          uri: saved.uri,
          base64: saved.base64,
          ext: "jpg",
          mimeType: "image/jpeg",
          width: saved.width,
          height: saved.height,
        };
      }
    } catch {
      // Retry using base64 data URI if direct URI loading failed on this device/scheme.
      if (asset.uri?.trim() && asset.base64?.trim()) {
        try {
          const dataUri = `data:${asset.mimeType || "image/jpeg"};base64,${asset.base64.trim()}`;
          const saved = await manipulateToJpeg(
            dataUri,
            asset.width,
            asset.height,
            maxDimension,
            compress,
          );
          if (saved.base64 && saved.base64.length > 0) {
            return {
              uri: saved.uri,
              base64: saved.base64,
              ext: "jpg",
              mimeType: "image/jpeg",
              width: saved.width,
              height: saved.height,
            };
          }
        } catch {
          // Fall back below to raw bytes reading.
        }
      }
    }
  }

  const ext = detectImageExtension(asset);
  return {
    uri: asset.uri,
    base64: asset.base64 ?? null,
    ext,
    mimeType: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg",
  };
}

export type StorageBucket = "yatra-media" | "chat-files" | "organiser-docs" | "payment-proofs";

export async function uploadImage(
  bucket: StorageBucket,
  path: string,
  uri: string,
  options?: {
    base64?: string | null;
    preset?: ImageUploadPreset;
    maxBytes?: number;
    skipCompression?: boolean;
    width?: number | null;
    height?: number | null;
  },
) {
  let effectiveUri = uri;
  let effectiveBase64 = options?.base64 ?? null;

  if (!options?.skipCompression) {
    const prepared = await prepareImageForUpload(
      {
        uri,
        base64: options?.base64,
        width: options?.width,
        height: options?.height,
      },
      options?.preset ?? "default",
    );
    effectiveUri = prepared.uri;
    effectiveBase64 = prepared.base64;
  }

  const bytes = effectiveBase64?.trim()
    ? decodeBase64ToArrayBuffer(effectiveBase64)
    : await readUriAsArrayBuffer(effectiveUri);

  if (!hasValidMediaMagicBytes(bytes)) {
    throw new Error("Selected file could not be read as a valid image. Please pick another image.");
  }
  if (options?.maxBytes && bytes.byteLength > options.maxBytes) {
    const maxMb = Math.round((options.maxBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`Image is too large even after compression (max ${maxMb} MB).`);
  }

  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: detectContentTypeFromBytes(bytes, path),
    upsert: true,
  });
  if (error) throw new Error(error.message);
  return path;
}

/**
 * Validates and uploads a PDF document (up to maxBytes) to Supabase Storage.
 */
export async function uploadDocumentPdf(
  bucket: StorageBucket,
  path: string,
  uri: string,
  maxBytes = 10 * 1024 * 1024,
) {
  const bytes = await readUriAsArrayBuffer(uri);
  const head = bytes.byteLength >= 4 ? new Uint8Array(bytes, 0, 4) : null;
  const isPdf =
    head !== null &&
    head[0] === 0x25 &&
    head[1] === 0x50 &&
    head[2] === 0x44 &&
    head[3] === 0x46;

  if (!isPdf) {
    throw new Error("Selected file could not be read as a valid PDF document.");
  }
  if (bytes.byteLength > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`PDF file is too large (max ${maxMb} MB).`);
  }

  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: "application/pdf",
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
