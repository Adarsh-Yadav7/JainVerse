import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient, createUserClient } from "../_shared/supabase-admin.ts";

type Body = {
  action?: "request_reset" | "request_self";
  email?: string;
};

const EMAIL_RE = /^[^\s@%]+@[^\s@%]+\.[^\s@%]+$/;
const PHONE_EMAIL_SUFFIX = "@phone.jainyatra.local";
const RESET_REDIRECT_URL = "jainyatra://set-password";

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function isAllowedStaffEmail(email: string): boolean {
  return EMAIL_RE.test(email) && !email.endsWith(PHONE_EMAIL_SUFFIX);
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  try {
    const body = (await req.json().catch(() => ({}))) as Body;
    const action = body.action ?? "request_reset";
    const admin = createAdminClient();

    if (action === "request_self") {
      const authHeader = req.headers.get("Authorization") ?? "";
      if (!authHeader) return jsonError("Sign in as an organiser first.", 401, "UNAUTHORIZED");

      const userClient = createUserClient(authHeader);
      const { data: authData, error: authErr } = await userClient.auth.getUser();
      if (authErr || !authData.user) {
        return jsonError("Sign in as an organiser first.", 401, "UNAUTHORIZED");
      }

      const authEmail = normalizeEmail(authData.user.email);
      if (!isAllowedStaffEmail(authEmail)) {
        return jsonError(
          "No registered organiser email address is linked to this account.",
          404,
          "NO_REGISTERED_EMAIL",
        );
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("role, is_active, account_status")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (
        profile?.role !== "organiser" ||
        profile.is_active === false ||
        (profile.account_status ?? "active") !== "active"
      ) {
        return jsonError("Active organiser account required.", 403, "FORBIDDEN");
      }

      const { data: organiser } = await admin
        .from("organisers")
        .select("id, email, account_status")
        .eq("profile_id", authData.user.id)
        .maybeSingle();

      const registeredEmail = normalizeEmail(organiser?.email);
      if (!organiser || organiser.account_status !== "active") {
        return jsonError("Active organiser account required.", 403, "FORBIDDEN");
      }
      if (!registeredEmail || !isAllowedStaffEmail(registeredEmail)) {
        return jsonError(
          "No registered organiser email address is linked to this account.",
          404,
          "NO_REGISTERED_EMAIL",
        );
      }
      if (registeredEmail !== authEmail) {
        return jsonError(
          "Your registered organiser email does not match your login email. Contact admin.",
          409,
          "EMAIL_MISMATCH",
        );
      }

      const { error: resetErr } = await admin.auth.resetPasswordForEmail(registeredEmail, {
        redirectTo: RESET_REDIRECT_URL,
      });
      if (resetErr) {
        return jsonError(
          resetErr.message ?? "Could not send password setup link.",
          500,
          "RESET_FAILED",
        );
      }

      await admin.from("audit_logs").insert({
        actor_id: authData.user.id,
        action: "request_organiser_password_reset",
        entity_type: "organiser",
        entity_id: organiser.id,
        payload: { email: registeredEmail, channel: "reset_email" },
      });

      return jsonResponse({ email: registeredEmail, sent: true });
    }

    if (action !== "request_reset") {
      return jsonError("Invalid action.", 400, "VALIDATION");
    }

    const email = normalizeEmail(body.email);
    if (!EMAIL_RE.test(email)) {
      return jsonError("Enter a valid registered organiser or admin email address.", 400, "VALIDATION");
    }

    // Never send password-reset mail to synthetic phone-auth traveller accounts.
    if (email.endsWith(PHONE_EMAIL_SUFFIX)) {
      return jsonError(
        "This email is not registered as an organiser or admin account.",
        404,
        "NOT_REGISTERED",
      );
    }

    let matchedTarget: {
      email: string;
      entityType: "organiser" | "admin";
      entityId: string;
      actorId: string;
    } | null = null;

    // 1. Check active registered organisers with an exact email match across organisers, profiles, and auth.users.
    const { data: orgRows } = await admin
      .from("organisers")
      .select("id, profile_id, email, account_status")
      .eq("email", email)
      .limit(5);

    for (const org of orgRows ?? []) {
      if (!org.profile_id || org.account_status !== "active") continue;
      if (normalizeEmail(org.email) !== email) continue;

      const { data: orgProfile } = await admin
        .from("profiles")
        .select("role, is_active, account_status")
        .eq("id", org.profile_id)
        .maybeSingle();

      if (
        orgProfile?.role !== "organiser" ||
        orgProfile.is_active === false ||
        (orgProfile.account_status ?? "active") !== "active"
      ) {
        continue;
      }

      const { data: authUserData } = await admin.auth.admin.getUserById(org.profile_id);
      if (normalizeEmail(authUserData?.user?.email) === email) {
        matchedTarget = {
          email,
          entityType: "organiser",
          entityId: org.id,
          actorId: org.profile_id,
        };
        break;
      }
    }

    // 2. Also allow active admin accounts to reset their staff password via email.
    if (!matchedTarget) {
      const { data: adminProfiles } = await admin
        .from("profiles")
        .select("id")
        .eq("role", "admin")
        .eq("is_active", true)
        .eq("account_status", "active")
        .limit(20);

      for (const row of adminProfiles ?? []) {
        const { data: authUserData } = await admin.auth.admin.getUserById(row.id);
        if (normalizeEmail(authUserData?.user?.email) === email) {
          matchedTarget = {
            email,
            entityType: "admin",
            entityId: row.id,
            actorId: row.id,
          };
          break;
        }
      }
    }

    // Do NOT send any email when no registered active organiser/admin email matches.
    if (!matchedTarget) {
      return jsonError(
        "This email is not registered as an organiser or admin account.",
        404,
        "NOT_REGISTERED",
      );
    }

    const { error: resetErr } = await admin.auth.resetPasswordForEmail(matchedTarget.email, {
      redirectTo: RESET_REDIRECT_URL,
    });
    if (resetErr) {
      console.error("set-password reset dispatch failed:", resetErr.message);
      return jsonError(
        resetErr.message ?? "Could not send password setup link.",
        500,
        "RESET_FAILED",
      );
    }

    await admin.from("audit_logs").insert({
      actor_id: matchedTarget.actorId,
      action: "request_password_reset",
      entity_type: matchedTarget.entityType,
      entity_id: matchedTarget.entityId,
      payload: { email: matchedTarget.email, channel: "reset_email" },
    });

    return jsonResponse({ sent: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonError(message, 500, "INTERNAL");
  }
});
