import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient, createUserClient } from "../_shared/supabase-admin.ts";

type Body = {
  confirm?: boolean;
};

const RETENTION_TABLES = [
  { table: "payments", column: "user_id" },
  { table: "chat_messages", column: "sender_id" },
  { table: "chat_reports", column: "reporter_id" },
  { table: "yatra_exports", column: "exported_by" },
  { table: "audit_logs", column: "actor_id" },
  { table: "organiser_invites", column: "invited_by" },
  { table: "traveller_reports", column: "reviewed_by" },
] as const;

function randomDeletedPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `Del!${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function hasAnyRow(
  admin: ReturnType<typeof createAdminClient>,
  table: string,
  column: string,
  value: string,
): Promise<boolean> {
  const { count, error } = await admin
    .from(table)
    .select("*", { count: "exact", head: true })
    .eq(column, value);
  if (error) {
    throw new Error(`Could not inspect ${table}: ${error.message}`);
  }
  return (count ?? 0) > 0;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405, "METHOD_NOT_ALLOWED");

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader) return jsonError("Sign in first to delete your account.", 401, "UNAUTHORIZED");

  try {
    const body = (await req.json().catch(() => ({}))) as Body;
    if (body.confirm !== true) {
      return jsonError("Explicit confirmation is required to delete your account.", 400, "CONFIRMATION_REQUIRED");
    }

    const userClient = createUserClient(authHeader);
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return jsonError("Sign in first to delete your account.", 401, "UNAUTHORIZED");
    }

    const userId = authData.user.id;
    const admin = createAdminClient();

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", userId)
      .maybeSingle();
    if (profileErr || !profile) {
      return jsonError("Account profile not found.", 404, "NOT_FOUND");
    }

    if (profile.role === "admin") {
      return jsonError("Admin accounts cannot be deleted from the mobile app.", 403, "FORBIDDEN");
    }

    let organiserRow: { id: string; logo_path: string | null; upi_qr_path: string | null } | null = null;
    let organiserHasYatras = false;

    if (profile.role === "organiser") {
      const { data: orgData, error: orgErr } = await admin
        .from("organisers")
        .select("id, logo_path, upi_qr_path")
        .eq("profile_id", userId)
        .maybeSingle();
      if (orgErr) throw new Error(orgErr.message);

      if (orgData) {
        organiserRow = orgData;
        const { count: activeYatrasCount, error: activeErr } = await admin
          .from("yatras")
          .select("id", { count: "exact", head: true })
          .eq("organiser_id", orgData.id)
          .in("status", ["published", "ongoing"]);
        if (activeErr) throw new Error(activeErr.message);
        if ((activeYatrasCount ?? 0) > 0) {
          return jsonError(
            "You cannot delete your organiser account while you have published or ongoing Trips. Wait until active Trips complete or contact support.",
            400,
            "ACTIVE_YATRAS",
          );
        }

        const { count: anyYatrasCount, error: anyYatrasErr } = await admin
          .from("yatras")
          .select("id", { count: "exact", head: true })
          .eq("organiser_id", orgData.id);
        if (anyYatrasErr) throw new Error(anyYatrasErr.message);
        organiserHasYatras = (anyYatrasCount ?? 0) > 0;
      }
    }

    const { data: userProfile } = await admin
      .from("user_profiles")
      .select("photo_path")
      .eq("user_id", userId)
      .maybeSingle();

    const mediaPaths = [
      userProfile?.photo_path,
      organiserRow?.logo_path,
      organiserRow?.upi_qr_path,
    ]
      .map((path) => (typeof path === "string" ? path.trim() : ""))
      .filter((path) => Boolean(path) && !path.startsWith("http"));

    if (mediaPaths.length > 0) {
      await admin.storage.from("yatra-media").remove(Array.from(new Set(mediaPaths))).catch(() => undefined);
    }

    // Remove push tokens, pending notifications, notification jobs, and withdraw optional marketing consent.
    await Promise.all([
      admin.from("device_tokens").delete().eq("user_id", userId),
      admin.from("notifications").delete().eq("user_id", userId),
      admin.from("notification_jobs").delete().eq("user_id", userId),
      admin
        .from("marketing_consents")
        .update({
          consent_status: false,
          withdrawn_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId),
      admin
        .from("interest_requests")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .in("status", ["submitted", "approved", "waitlisted"]),
    ]);

    const retainedChecks = await Promise.all(
      RETENTION_TABLES.map((item) => hasAnyRow(admin, item.table, item.column, userId)),
    );
    const mustRetainAuditStub = organiserHasYatras || retainedChecks.some(Boolean);

    if (!mustRetainAuditStub) {
      const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
      if (deleteErr) {
        throw new Error(`Could not delete account: ${deleteErr.message}`);
      }

      await admin.from("audit_logs").insert({
        actor_id: null,
        action: "account_deleted",
        entity_type: "profile",
        entity_id: userId,
        payload: { mode: "hard_deleted", role: profile.role },
      });

      return jsonResponse({ deleted: true, mode: "hard_deleted" });
    }

    const nowIso = new Date().toISOString();

    await admin
      .from("user_profiles")
      .update({
        email: null,
        date_of_birth: null,
        home_city_id: null,
        photo_path: null,
        emergency_contact_name: null,
        emergency_contact_phone: null,
        occupation_category: null,
        occupation_detail: null,
        notify_discovery: false,
        notify_booking: false,
        notify_travel: false,
        updated_at: nowIso,
      })
      .eq("user_id", userId);

    if (organiserRow) {
      await admin
        .from("organisers")
        .update({
          organiser_name: "Deleted Organiser",
          contact_person: null,
          mobile: null,
          email: null,
          city_id: null,
          public_city_id: null,
          business_name: null,
          description: null,
          logo_path: null,
          instagram_url: null,
          website_url: null,
          upi_id: null,
          upi_qr_path: null,
          is_featured: false,
          account_status: "blocked",
          blocked_reason: "Deleted by user",
          blocked_at: nowIso,
        })
        .eq("id", organiserRow.id);
    }

    await admin
      .from("profiles")
      .update({
        full_name: "Deleted User",
        phone: null,
        is_active: false,
        account_status: "blocked",
        blocked_reason: "Deleted by user",
        blocked_at: nowIso,
      })
      .eq("id", userId);

    const { error: authScrubErr } = await admin.auth.admin.updateUserById(userId, {
      email: `deleted-${userId}@deleted.invalid`,
      email_confirm: true,
      phone: "",
      password: randomDeletedPassword(),
      ban_duration: "876000h",
      user_metadata: {
        deleted: true,
        deleted_at: nowIso,
      },
    });
    if (authScrubErr) {
      throw new Error(`Could not finalise account deletion: ${authScrubErr.message}`);
    }

    // GoTrue ignores phone: "" in updateUserById, so explicitly release auth.users.phone
    // and remove phone identities so the number can register again from scratch.
    const { error: releaseErr } = await admin.rpc("release_deleted_auth_phone", {
      p_user_id: userId,
    });
    if (releaseErr) {
      throw new Error(`Could not release mobile number for re-registration: ${releaseErr.message}`);
    }

    await admin.from("audit_logs").insert({
      actor_id: userId,
      action: "account_deleted",
      entity_type: "profile",
      entity_id: userId,
      payload: { mode: "anonymised_retained", role: profile.role },
    });

    return jsonResponse({ deleted: true, mode: "anonymised_retained" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not delete account.";
    console.error("[delete-account]", message);
    return jsonError(message, 500, "INTERNAL");
  }
});
