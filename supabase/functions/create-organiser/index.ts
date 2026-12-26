import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { toE164 } from "../_shared/phone.ts";
import { createAdminClient, createUserClient } from "../_shared/supabase-admin.ts";

type Body = {
  action?: "create" | "reset";
  organiser_id?: string;
  organiser_name?: string;
  contact_person?: string;
  mobile?: string;
  email?: string;
  password?: string;
  city_id?: string | null;
  business_name?: string;
  description?: string;
  admin_notes?: string;
  upi_id?: string;
  upi_qr_path?: string | null;
};

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader) return jsonError("Sign in as an admin first.", 401, "UNAUTHORIZED");

  try {
    const userClient = createUserClient(authHeader);
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return jsonError("Sign in as an admin first.", 401, "UNAUTHORIZED");

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role, is_active")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profile?.role !== "admin" || profile.is_active === false) {
      return jsonError("Only an admin can create organiser accounts.", 403, "FORBIDDEN");
    }

    const body = (await req.json()) as Body;

    if (body.action === "reset") {
      if (!body.organiser_id) return jsonError("Organiser id is required.", 400, "VALIDATION");
      const { data: organiser } = await admin
        .from("organisers")
        .select("profile_id, email, account_status")
        .eq("id", body.organiser_id)
        .maybeSingle();
      if (!organiser?.profile_id) {
        return jsonError("Organiser not found.", 404, "NOT_FOUND");
      }

      const organiserEmail = (organiser.email ?? "").trim().toLowerCase();
      if (!organiserEmail || organiserEmail.endsWith("@phone.jainyatra.local")) {
        return jsonError(
          "No registered organiser email address is saved for this organiser.",
          404,
          "NO_REGISTERED_EMAIL",
        );
      }

      const { data: orgProfile } = await admin
        .from("profiles")
        .select("role")
        .eq("id", organiser.profile_id)
        .maybeSingle();
      if (orgProfile?.role !== "organiser") {
        return jsonError("Linked account is not an organiser account.", 400, "VALIDATION");
      }

      const { data: authUserData, error: authUserErr } = await admin.auth.admin.getUserById(
        organiser.profile_id,
      );
      const targetEmail = authUserData?.user?.email?.trim().toLowerCase() ?? "";
      if (authUserErr || !targetEmail || targetEmail.endsWith("@phone.jainyatra.local")) {
        return jsonError(
          authUserErr?.message ?? "Registered organiser email not found.",
          404,
          "NOT_FOUND",
        );
      }
      if (organiserEmail !== targetEmail) {
        return jsonError(
          "Organiser email does not match the linked login email. Update it before sending a reset link.",
          409,
          "EMAIL_MISMATCH",
        );
      }

      const { error: resetErr } = await admin.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: "jainyatra://set-password",
      });
      if (resetErr) {
        return jsonError(
          resetErr.message ?? "Could not send password setup link.",
          500,
          "RESET_FAILED",
        );
      }

      await admin.from("organiser_invites").insert({
        organiser_id: body.organiser_id,
        invited_by: authData.user.id,
        channel: "reset_email",
      });

      await admin.from("audit_logs").insert({
        actor_id: authData.user.id,
        action: "reset_organiser_access",
        entity_type: "organiser",
        entity_id: body.organiser_id,
        payload: { email: targetEmail, channel: "reset_email" },
      });

      return jsonResponse({
        email: targetEmail,
        sent: true,
      });
    }

    const email = (body.email ?? "").trim().toLowerCase();
    const name = (body.organiser_name ?? "").trim();
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !name) return jsonError("Organiser name and email are required.", 400, "VALIDATION");
    if (password.length < 8 || password.trim().length === 0) {
      return jsonError("Temporary password must be at least 8 characters.", 400, "VALIDATION");
    }
    const phone = body.mobile ? toE164(body.mobile) : null;

    // Provision the organiser with the admin-supplied temporary password.
    // Never echo, return, or log the password; organisers can later update it via email link.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: phone ?? undefined,
      phone_confirm: phone ? true : undefined,
      user_metadata: { role: "organiser", full_name: name, phone },
    });
    if (createError || !created.user) {
      return jsonError(createError?.message ?? "Could not create the login.", 500, "USER_CREATE_FAILED");
    }

    const { error: profileError } = await admin
      .from("profiles")
      .update({
        role: "organiser",
        full_name: name,
        phone,
        is_active: true,
      })
      .eq("id", created.user.id);
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
      return jsonError(profileError.message, 500, "PROFILE_UPDATE_FAILED");
    }

    const { data: organiser, error: orgError } = await admin
      .from("organisers")
      .insert({
        profile_id: created.user.id,
        organiser_name: name,
        contact_person: body.contact_person ?? name,
        mobile: phone,
        email,
        city_id: body.city_id || null,
        business_name: body.business_name ?? null,
        description: body.description ?? null,
        admin_notes: body.admin_notes ?? null,
        upi_id: body.upi_id?.trim() || null,
        upi_qr_path: body.upi_qr_path?.trim() || null,
        verification_status: "unverified",
        account_status: "active",
      })
      .select("id")
      .single();

    if (orgError) {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
      return jsonError(orgError.message, 500, "ORGANISER_CREATE_FAILED");
    }

    await admin.from("organiser_invites").insert({
      organiser_id: organiser.id,
      invited_by: authData.user.id,
      channel: "temp_password",
    });

    await admin.from("audit_logs").insert({
      actor_id: authData.user.id,
      action: "create_organiser",
      entity_type: "organiser",
      entity_id: organiser.id,
      payload: { email, channel: "temp_password" },
    });

    return jsonResponse({
      organiser_id: organiser.id,
      email,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonError(message, 500, "INTERNAL");
  }
});
