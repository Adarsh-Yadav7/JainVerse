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
  city_id?: string | null;
  business_name?: string;
  description?: string;
  admin_notes?: string;
  upi_id?: string;
  upi_qr_path?: string | null;
};

function randomBootstrapPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `Jy!${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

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
        .select("profile_id, email")
        .eq("id", body.organiser_id)
        .maybeSingle();
      if (!organiser?.profile_id || !organiser.email) {
        return jsonError("Organiser not found.", 404, "NOT_FOUND");
      }

      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: organiser.email,
        options: { redirectTo: "jainyatra://set-password" },
      });
      if (linkErr || !linkData?.properties?.action_link) {
        return jsonError(linkErr?.message ?? "Could not generate setup link.", 500, "RESET_FAILED");
      }

      await admin.from("organiser_invites").insert({
        organiser_id: body.organiser_id,
        invited_by: authData.user.id,
        channel: "recovery_link",
      });

      await admin.from("audit_logs").insert({
        actor_id: authData.user.id,
        action: "reset_organiser_access",
        entity_type: "organiser",
        entity_id: body.organiser_id,
        payload: { channel: "recovery_link" },
      });

      return jsonResponse({
        email: organiser.email,
        setup_link: linkData.properties.action_link,
      });
    }

    const email = (body.email ?? "").trim().toLowerCase();
    const name = (body.organiser_name ?? "").trim();
    if (!email || !name) return jsonError("Organiser name and email are required.", 400, "VALIDATION");
    const phone = body.mobile ? toE164(body.mobile) : null;

    // Provision with an unshared high-entropy bootstrap secret, then issue a one-time setup link
    // so no plain-text password is ever returned or transmitted.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password: randomBootstrapPassword(),
      email_confirm: true,
      phone: phone ?? undefined,
      phone_confirm: phone ? true : undefined,
      user_metadata: { role: "organiser", full_name: name, phone },
    });
    if (createError || !created.user) {
      return jsonError(createError?.message ?? "Could not create the login.", 500, "USER_CREATE_FAILED");
    }

    await admin
      .from("profiles")
      .update({
        role: "organiser",
        full_name: name,
        phone,
        is_active: true,
      })
      .eq("id", created.user.id);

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

    if (orgError) return jsonError(orgError.message, 500, "ORGANISER_CREATE_FAILED");

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo: "jainyatra://set-password" },
    });
    if (linkErr || !linkData?.properties?.action_link) {
      return jsonError(
        linkErr?.message ?? "Account created, but setup link could not be generated.",
        500,
        "LINK_FAILED",
      );
    }

    await admin.from("organiser_invites").insert({
      organiser_id: organiser.id,
      invited_by: authData.user.id,
      channel: "setup_link",
    });

    await admin.from("audit_logs").insert({
      actor_id: authData.user.id,
      action: "create_organiser",
      entity_type: "organiser",
      entity_id: organiser.id,
      payload: { email, channel: "setup_link" },
    });

    return jsonResponse({
      organiser_id: organiser.id,
      email,
      setup_link: linkData.properties.action_link,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonError(message, 500, "INTERNAL");
  }
});
