import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

// In-app notifications are already written by Postgres.
// This function delivers push only when FCM is configured. Otherwise it marks jobs skipped.
Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const fcmKey = Deno.env.get("FCM_SERVER_KEY");
  const admin = createAdminClient();
  const { data: jobs, error } = await admin
    .from("notification_jobs")
    .select("id, user_id, title, body")
    .eq("status", "pending")
    .limit(50);
  if (error) return jsonError(error.message, 500);

  if (!fcmKey) {
    const ids = (jobs ?? []).map((job) => job.id);
    if (ids.length) {
      await admin.from("notification_jobs").update({ status: "skipped_no_fcm" }).in("id", ids);
    }
    return jsonResponse({ delivered: 0, skipped: ids.length, reason: "FCM_SERVER_KEY is not set. In-app notifications still work." });
  }

  let delivered = 0;
  for (const job of jobs ?? []) {
    const { data: tokens } = await admin.from("device_tokens").select("token").eq("user_id", job.user_id);
    let ok = false;
    for (const row of tokens ?? []) {
      const res = await fetch("https://fcm.googleapis.com/fcm/send", {
        method: "POST",
        headers: { Authorization: `key=${fcmKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: row.token, notification: { title: job.title, body: job.body } }),
      });
      ok = ok || res.ok;
    }
    await admin.from("notification_jobs").update({ status: ok ? "sent" : "skipped_no_device" }).eq("id", job.id);
    if (ok) delivered += 1;
  }
  return jsonResponse({ delivered, skipped: (jobs ?? []).length - delivered });
});
