import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { internalEmail, issueSession, toE164 } from "../_shared/phone.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

type Body = { idToken?: string; phone?: string };

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const projectId = Deno.env.get("FIREBASE_PROJECT_ID");
  if (!projectId) {
    return jsonError(
      "Firebase is not configured. Use the development OTP until FIREBASE_PROJECT_ID is set.",
      501,
      "FIREBASE_NOT_CONFIGURED",
    );
  }

  try {
    const body = (await req.json()) as Body;
    if (!body.idToken) return jsonError("Firebase ID token is required.", 400, "VALIDATION");
    const tokenInfo = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.idToken)}`);
    if (!tokenInfo.ok) return jsonError("Could not verify the phone token.", 401, "TOKEN_INVALID");
    const info = (await tokenInfo.json()) as { aud?: string; phone_number?: string };
    if (info.aud !== projectId) return jsonError("Token audience does not match this project.", 401, "TOKEN_AUDIENCE");

    const phone = toE164(info.phone_number || body.phone || "");
    if (!phone) return jsonError("Phone number missing from token.", 400, "VALIDATION");

    const admin = createAdminClient();
    const email = internalEmail(phone);
    const { data: existing } = await admin
      .from("profiles")
      .select("id, is_active, account_status, blocked_reason")
      .eq("phone", phone)
      .maybeSingle();

    if (existing && (!existing.is_active || existing.account_status !== "active")) {
      const reason = existing.blocked_reason ? ` Reason: ${existing.blocked_reason}` : "";
      return jsonError(`Your account has been blocked or suspended.${reason}`, 403, "ACCOUNT_BLOCKED");
    }
    let userId = existing?.id as string | undefined;
    if (!userId) {
      const { data: created, error } = await admin.auth.admin.createUser({
        phone,
        phone_confirm: true,
        email,
        email_confirm: true,
        user_metadata: { role: "traveller", full_name: "", phone },
      });
      if (error || !created.user) return jsonError(error?.message ?? "Could not create the account.", 500);
      userId = created.user.id;
    }
    const session = await issueSession(admin, email);
    return jsonResponse({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user_type: "traveller",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonError(message, 500, "INTERNAL");
  }
});
