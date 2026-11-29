import Constants from "expo-constants";

type Extra = { supabaseUrl?: string; supabaseAnonKey?: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function read(name: string, fromExtra?: string): string {
  return (fromExtra ?? process.env[name] ?? "").trim();
}

export const env = {
  supabaseUrl: read("EXPO_PUBLIC_SUPABASE_URL", extra.supabaseUrl),
  supabaseAnonKey: read("EXPO_PUBLIC_SUPABASE_ANON_KEY", extra.supabaseAnonKey),
};

export const hasSupabaseKey = Boolean(env.supabaseUrl && env.supabaseAnonKey);

export type MediaVariant = "thumbnail" | "card" | "medium" | "large";

export type MediaVariantPaths = {
  storage_path?: string | null;
  thumbnail_path?: string | null;
  card_path?: string | null;
  medium_path?: string | null;
  large_path?: string | null;
};

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${env.supabaseUrl}/storage/v1/object/public/yatra-media/${path}`;
}

/**
 * Selects the best processed image variant when available, falling back to the
 * original storage_path so existing images continue working without changes.
 */
export function resolveVariantUrl(paths: MediaVariantPaths, variant: MediaVariant): string | null {
  const ordered: (string | null | undefined)[] =
    variant === "thumbnail"
      ? [paths.thumbnail_path, paths.card_path, paths.medium_path, paths.storage_path]
      : variant === "card"
        ? [paths.card_path, paths.medium_path, paths.storage_path]
        : variant === "medium"
          ? [paths.medium_path, paths.large_path, paths.storage_path]
          : [paths.large_path, paths.medium_path, paths.storage_path];

  const chosen = ordered.find((p) => Boolean(p && p.trim()));
  return mediaUrl(chosen);
}
