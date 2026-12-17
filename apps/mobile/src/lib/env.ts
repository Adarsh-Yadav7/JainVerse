import { toE164India } from "@jain-yatra/shared";
import Constants from "expo-constants";

type Extra = {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  firebaseEnabled?: string;
  firebaseApiKey?: string;
  firebaseProjectId?: string;
  firebaseAuthDomain?: string;
  testOtpPhones?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function read(staticEnv: string | undefined, fromExtra?: string): string {
  return (fromExtra?.trim() || staticEnv?.trim() || "").trim();
}

const firebaseProjectId =
  read(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, extra.firebaseProjectId) ||
  read(process.env.FIREBASE_PROJECT_ID);
const firebaseApiKey = read(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, extra.firebaseApiKey);
const rawFirebaseEnabled = read(
  process.env.EXPO_PUBLIC_FIREBASE_ENABLED,
  extra.firebaseEnabled,
).toLowerCase();
const firebaseEnabled =
  rawFirebaseEnabled === "false" || rawFirebaseEnabled === "0"
    ? false
    : rawFirebaseEnabled === "true" || rawFirebaseEnabled === "1"
      ? Boolean(firebaseApiKey && firebaseProjectId)
      : Boolean(firebaseApiKey && firebaseProjectId);
const firebaseAuthDomain =
  read(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN, extra.firebaseAuthDomain) ||
  (firebaseProjectId ? `${firebaseProjectId}.firebaseapp.com` : "");

const testOtpPhones = read(process.env.EXPO_PUBLIC_TEST_OTP_PHONES, extra.testOtpPhones)
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => toE164India(entry));

export function isTestOtpPhone(phone: string | null | undefined): boolean {
  if (!phone || testOtpPhones.length === 0) return false;
  const normalized = toE164India(phone);
  return testOtpPhones.includes(normalized);
}

export const env = {
  supabaseUrl: read(process.env.EXPO_PUBLIC_SUPABASE_URL, extra.supabaseUrl),
  supabaseAnonKey: read(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, extra.supabaseAnonKey),
  firebaseEnabled,
  firebaseApiKey,
  firebaseProjectId,
  firebaseAuthDomain,
  testOtpPhones,
};

export const hasSupabaseKey = Boolean(env.supabaseUrl && env.supabaseAnonKey);
export const hasFirebasePhoneAuth = Boolean(
  env.firebaseEnabled && env.firebaseApiKey && env.firebaseProjectId && env.firebaseAuthDomain,
);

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
