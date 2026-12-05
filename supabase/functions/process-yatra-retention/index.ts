import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient } from "../_shared/supabase-admin.ts";

type ClaimedRetentionJob = {
  job_id: string;
  yatra_id: string;
  yatra_name: string;
  delete_after: string;
  payment_proof_paths: string[] | null;
  chat_file_paths: string[] | null;
  export_file_paths: string[] | null;
};

async function removeStoragePaths(
  admin: ReturnType<typeof createAdminClient>,
  bucket: "payment-proofs" | "chat-files" | "yatra-exports",
  paths: string[],
): Promise<number> {
  const uniquePaths = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));
  if (uniquePaths.length === 0) return 0;

  let removedCount = 0;
  for (let i = 0; i < uniquePaths.length; i += 100) {
    const batch = uniquePaths.slice(i, i + 100);
    const { data, error } = await admin.storage.from(bucket).remove(batch);
    if (error) {
      throw new Error(`Storage delete failed in ${bucket}: ${error.message}`);
    }
    removedCount += data?.length ?? batch.length;
  }
  return removedCount;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  // Allow scheduled pg_net / cron invocation using dedicated secret or service_role key.
  const cronSecret = Deno.env.get("RETENTION_CRON_SECRET")?.trim();
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  const providedCron = req.headers.get("x-cron-secret")?.trim();
  const authBearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();

  const authorizedByCron = Boolean(cronSecret && providedCron && providedCron === cronSecret);
  const authorizedByServiceRole = Boolean(serviceKey && authBearer && authBearer === serviceKey);

  if (!authorizedByCron && !authorizedByServiceRole) {
    return jsonError("Unauthorized worker request.", 401);
  }

  const admin = createAdminClient();

  try {
    // 1. Dispatch 24h and 3h advance deletion reminders idempotently.
    const { data: remindersDispatched, error: notifErr } = await admin.rpc(
      "dispatch_yatra_retention_notifications",
    );
    if (notifErr) throw notifErr;

    // 2. Claim any Yatras whose 72-hour retention window has expired.
    const { data: jobs, error: claimErr } = await admin.rpc("claim_due_yatra_retention_jobs", {
      p_limit: 25,
    });
    if (claimErr) throw claimErr;

    const claimed = (jobs ?? []) as ClaimedRetentionJob[];
    const results: Array<{ yatraId: string; status: string; error?: string; details?: unknown }> = [];

    for (const job of claimed) {
      try {
        const [proofsDeleted, chatFilesDeleted, exportsDeleted] = await Promise.all([
          removeStoragePaths(admin, "payment-proofs", job.payment_proof_paths ?? []),
          removeStoragePaths(admin, "chat-files", job.chat_file_paths ?? []),
          removeStoragePaths(admin, "yatra-exports", job.export_file_paths ?? []),
        ]);

        const totalStorageDeleted = proofsDeleted + chatFilesDeleted + exportsDeleted;
        const { data: dbResult, error: completeErr } = await admin.rpc(
          "complete_yatra_data_deletion",
          {
            p_yatra_id: job.yatra_id,
            p_deleted_storage_files: totalStorageDeleted,
          },
        );
        if (completeErr) throw completeErr;

        results.push({
          yatraId: job.yatra_id,
          status: "completed",
          details: dbResult,
        });
      } catch (jobErr) {
        const message = jobErr instanceof Error ? jobErr.message : "Retention deletion error";
        await admin.rpc("fail_yatra_data_deletion", {
          p_yatra_id: job.yatra_id,
          p_error: message,
        });
        results.push({
          yatraId: job.yatra_id,
          status: "failed",
          error: message,
        });
      }
    }

    return jsonResponse({
      remindersDispatched: Number(remindersDispatched ?? 0),
      processedCount: results.length,
      results,
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Retention worker failed.", 500);
  }
});

