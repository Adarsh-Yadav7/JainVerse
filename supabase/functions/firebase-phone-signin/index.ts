import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { verifyFirebaseIdToken } from "../_shared/firebase-jwt.ts";
import { internalEmail, issueSession, toE164 } from "../_shared/phone.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

type Body = { idToken?: string; phone?: string };

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const projectId = Deno.env.get("FIREBASE_PROJECT_ID")?.trim();
  if (!projectId) {
    return jsonError(
      "Firebase is not configured. Use the development OTP until FIREBASE_PROJECT_ID is set.",
      501,
      "FIREBASE_NOT_CONFIGURED",
    );
  }

  try {
    const body = (await req.json()) as Body;
    if (!body.idToken) {
      return jsonError("Firebase ID token is required.", 400, "VALIDATION");
    }

    let claims;
    try {
      claims = await verifyFirebaseIdToken(body.idToken, projectId);
    } catch (verifyErr) {
      const reason = verifyErr instanceof Error ? verifyErr.message : "Could not verify the phone token.";
      const code = reason.includes("audience") ? "TOKEN_AUDIENCE" : "TOKEN_INVALID";
      return jsonError(reason, 401, code);
    }

    if (!claims.phone_number) {
      return jsonError("Phone number missing from token.", 400, "VALIDATION");
    }

    const phone = toE164(claims.phone_number);
    if (!phone || phone.length < 8) {
      return jsonError("Phone number missing from token.", 400, "VALIDATION");
    }

    if (body.phone && toE164(body.phone) !== phone) {
      return jsonError("Verified phone number does not match this sign-in request.", 401, "PHONE_MISMATCH");
    }

    const admin = createAdminClient();
    const email = internalEmail(phone);
    const { data: existing } = await admin
      .from("profiles")
      .select("id, role, is_active, account_status, blocked_reason")
      .eq("phone", phone)
      .maybeSingle();

    if (existing && (!existing.is_active || existing.account_status !== "active")) {
      const reason = existing.blocked_reason ? ` Reason: ${existing.blocked_reason}` : "";
      return jsonError(`Your account has been blocked or suspended.${reason}`, 403, "ACCOUNT_BLOCKED");
    }

    if (existing && existing.role && existing.role !== "traveller") {
      return jsonError(
        "Organiser and admin accounts must sign in using their staff email and password.",
        403,
        "STAFF_PASSWORD_REQUIRED",
      );
    }

    let userId = existing?.id as string | undefined;
    let sessionEmail = email;

    if (!userId) {
      const { data: created, error } = await admin.auth.admin.createUser({
        phone,
        phone_confirm: true,
        email,
        email_confirm: true,
        user_metadata: { role: "traveller", full_name: "", phone },
      });
      if (error || !created.user) {
        return jsonError(error?.message ?? "Could not create the account.", 500, "USER_CREATE_FAILED");
      }
      userId = created.user.id;
      await admin.from("profiles").update({ phone, role: "traveller" }).eq("id", userId);
    } else {
      const { data: authUser } = await admin.auth.admin.getUserById(userId);
      if (authUser.user?.email) {
        sessionEmail = authUser.user.email;
      } else {
        await admin.auth.admin.updateUserById(userId, {
          email,
          email_confirm: true,
          phone,
          phone_confirm: true,
        });
      }
    }

    const session = await issueSession(admin, sessionEmail);
    return jsonResponse({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      token_type: session.token_type,
      user_type: "traveller",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    console.error("[firebase-phone-signin]", message);
    return jsonError(message, 500, "INTERNAL");
  }
});
