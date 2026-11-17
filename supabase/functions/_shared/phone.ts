import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export function toE164(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

export function internalEmail(phone: string): string {
  return `${phone.replace(/\D/g, "")}@phone.jainyatra.local`;
}

export async function issueSession(admin: SupabaseClient, email: string) {
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkError || !linkData?.properties?.hashed_token) {
    throw new Error(linkError?.message ?? "Could not create a sign-in link.");
  }
  const { data: sessionData, error: sessionError } = await admin.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: "email",
  });
  if (sessionError || !sessionData.session) {
    throw new Error(sessionError?.message ?? "Could not create a session.");
  }
  return sessionData.session;
}
