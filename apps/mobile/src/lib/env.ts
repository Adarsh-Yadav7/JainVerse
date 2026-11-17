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

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${env.supabaseUrl}/storage/v1/object/public/yatra-media/${path}`;
}
