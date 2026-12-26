import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_BATCH_SIZE = 100;

type JobRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
};

type DeviceTokenRow = {
  id: string;
  user_id: string;
  token: string;
  platform: string | null;
};

type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  sound: "default";
  channelId: "default";
  priority: "high";
  data: Record<string, unknown>;
};

type ExpoTicket = {
  status?: "ok" | "error";
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
};

function isExpoPushToken(token: string): boolean {
  return token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[");
}

// In-app notifications are already written by Postgres into public.notifications.
// This Edge Function drains pending public.notification_jobs via the Expo Push Service (free).
Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const workerSecret = Deno.env.get("PUSH_WORKER_SECRET")?.trim();
  if (workerSecret) {
    const provided = req.headers.get("x-push-secret")?.trim();
    if (!provided || provided !== workerSecret) {
      return jsonError("Unauthorized.", 401);
    }
  }

  let requestedJobId: string | null = null;
  try {
    const body = (await req.json()) as { job_id?: unknown } | null;
    if (body && typeof body.job_id === "string" && body.job_id.trim()) {
      requestedJobId = body.job_id.trim();
    }
  } catch {
    // Empty or non-JSON body is fine; drain pending queue.
  }

  const admin = createAdminClient();

  let candidatesQuery = admin
    .from("notification_jobs")
    .select("id")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(EXPO_BATCH_SIZE);

  if (requestedJobId) {
    candidatesQuery = candidatesQuery.eq("id", requestedJobId);
  }

  const { data: candidates, error: candErr } = await candidatesQuery;
  if (candErr) return jsonError(candErr.message, 500);

  const candidateIds = (candidates ?? []).map((row) => row.id as string);
  if (candidateIds.length === 0) {
    // If a specific job_id was already claimed/processed by another trigger, succeed cleanly.
    return jsonResponse({ claimed: 0, delivered: 0, skipped: 0, failed: 0, removedTokens: 0 });
  }

  // Atomically claim rows so concurrent INSERT triggers never double-send the same alert.
  const { data: claimedRows, error: claimErr } = await admin
    .from("notification_jobs")
    .update({ status: "processing" })
    .in("id", candidateIds)
    .eq("status", "pending")
    .select("id, user_id, title, body, payload");

  if (claimErr) return jsonError(claimErr.message, 500);
  const jobs = (claimedRows ?? []) as JobRow[];
  if (jobs.length === 0) {
    return jsonResponse({ claimed: 0, delivered: 0, skipped: 0, failed: 0, removedTokens: 0 });
  }

  const userIds = Array.from(new Set(jobs.map((j) => j.user_id)));
  const { data: tokenRows, error: tokErr } = await admin
    .from("device_tokens")
    .select("id, user_id, token, platform")
    .in("user_id", userIds);

  if (tokErr) {
    await admin.from("notification_jobs").update({ status: "pending" }).in("id", jobs.map((j) => j.id));
    return jsonError(tokErr.message, 500);
  }

  const tokensByUser = new Map<string, DeviceTokenRow[]>();
  for (const row of (tokenRows ?? []) as DeviceTokenRow[]) {
    if (!isExpoPushToken(row.token)) continue;
    const list = tokensByUser.get(row.user_id) ?? [];
    list.push(row);
    tokensByUser.set(row.user_id, list);
  }

  const outbound: Array<{ jobId: string; tokenRow: DeviceTokenRow; message: ExpoMessage }> = [];
  const skippedIds: string[] = [];

  for (const job of jobs) {
    const userTokens = tokensByUser.get(job.user_id) ?? [];
    if (userTokens.length === 0) {
      skippedIds.push(job.id);
      continue;
    }
    const payload = job.payload && typeof job.payload === "object" ? job.payload : {};
    for (const tokenRow of userTokens) {
      outbound.push({
        jobId: job.id,
        tokenRow,
        message: {
          to: tokenRow.token,
          title: job.title,
          body: job.body,
          sound: "default",
          channelId: "default",
          priority: "high",
          data: payload,
        },
      });
    }
  }

  const jobOk = new Set<string>();
  const jobHardFail = new Set<string>();
  const jobUnregisteredOnly = new Set<string>();
  const staleTokenIds = new Set<string>();

  for (let i = 0; i < outbound.length; i += EXPO_BATCH_SIZE) {
    const chunk = outbound.slice(i, i + EXPO_BATCH_SIZE);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk.map((item) => item.message)),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error("Expo Push HTTP error:", res.status, errText);
        for (const item of chunk) jobHardFail.add(item.jobId);
        continue;
      }

      const json = (await res.json()) as { data?: ExpoTicket[] };
      const tickets = Array.isArray(json?.data) ? json.data : [];

      for (let j = 0; j < chunk.length; j += 1) {
        const item = chunk[j];
        const ticket = tickets[j];
        if (ticket?.status === "ok") {
          jobOk.add(item.jobId);
        } else if (ticket?.details?.error === "DeviceNotRegistered") {
          staleTokenIds.add(item.tokenRow.id);
          jobUnregisteredOnly.add(item.jobId);
        } else {
          console.error("Expo Push ticket error:", ticket?.message ?? ticket?.details?.error ?? "unknown");
          jobHardFail.add(item.jobId);
        }
      }
    } catch (err) {
      console.error("Expo Push fetch failed:", err);
      for (const item of chunk) jobHardFail.add(item.jobId);
    }
  }

  if (staleTokenIds.size > 0) {
    await admin.from("device_tokens").delete().in("id", Array.from(staleTokenIds));
  }

  const sentIds: string[] = [];
  const failedIds: string[] = [];

  for (const job of jobs) {
    if (skippedIds.includes(job.id)) continue;
    if (jobOk.has(job.id)) {
      sentIds.push(job.id);
    } else if (jobHardFail.has(job.id)) {
      failedIds.push(job.id);
    } else if (jobUnregisteredOnly.has(job.id)) {
      skippedIds.push(job.id);
    } else {
      failedIds.push(job.id);
    }
  }

  const updates: PromiseLike<unknown>[] = [];
  if (sentIds.length > 0) {
    updates.push(
      admin.from("notification_jobs").update({ status: "sent" }).in("id", sentIds),
    );
  }
  if (skippedIds.length > 0) {
    updates.push(
      admin.from("notification_jobs").update({ status: "skipped_no_device" }).in("id", skippedIds),
    );
  }
  if (failedIds.length > 0) {
    updates.push(
      admin.from("notification_jobs").update({ status: "failed" }).in("id", failedIds),
    );
  }
  await Promise.all(updates);

  return jsonResponse({
    claimed: jobs.length,
    delivered: sentIds.length,
    skipped: skippedIds.length,
    failed: failedIds.length,
    removedTokens: staleTokenIds.size,
  });
});
