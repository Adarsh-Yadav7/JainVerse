import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { internalEmail, issueSession, toE164 } from "../_shared/phone.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

type Body = { phone?: string; otp?: string };

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405, "METHOD_NOT_ALLOWED");

  try {
    const body = (await req.json()) as Body;
    const phone = toE164(body.phone ?? "");
    const otp = (body.otp ?? "").trim();
    if (!phone || phone.length < 8) return jsonError("Enter a valid mobile number.", 400, "VALIDATION");

    const admin = createAdminClient();
    const { data: settings, error: settingsError } = await admin
      .from("platform_settings")
      .select("allow_dev_otp, dev_otp_code")
      .eq("id", 1)
      .maybeSingle();
    if (settingsError) return jsonError("Could not read sign-in settings.", 500, "SETTINGS");
    if (!settings?.allow_dev_otp) {
      return jsonError("SMS sign-in is not configured yet. Ask an admin to enable the development code or connect Firebase.", 403, "OTP_DISABLED");
    }
    if (otp !== settings.dev_otp_code) return jsonError("That code is not correct.", 401, "OTP_INVALID");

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
    let sessionEmail = email;
    if (!userId) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        phone,
        phone_confirm: true,
        email,
        email_confirm: true,
        user_metadata: { role: "traveller", full_name: "", phone },
      });
      if (createError || !created.user) {
        return jsonError(createError?.message ?? "Could not create the account.", 500, "USER_CREATE_FAILED");
      }
      userId = created.user.id;
      await admin.from("profiles").update({ phone, role: "traveller" }).eq("id", userId);
    } else {
      const { data: authUser } = await admin.auth.admin.getUserById(userId);
      if (authUser.user?.email) {
        sessionEmail = authUser.user.email;
      } else {
        await admin.auth.admin.updateUserById(userId, { email, email_confirm: true, phone, phone_confirm: true });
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
    console.error("[dev-phone-signin]", message);
    return jsonError(message, 500, "INTERNAL");
  }
});
