import * as pdfLib from "npm:pdf-lib@1.17.1";
import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import { createAdminClient, createUserClient } from "../_shared/supabase-admin.ts";
import {
  buildYatraExportPdf,
  detectImageKind,
  type ExportAttachmentData,
  type ExportChatMessageRow,
  type ExportParticipantRow,
  type ExportPaymentRow,
} from "../_shared/yatra-export-pdf.ts";

type RequestBody = {
  yatraId?: string;
};

const MAX_EMBED_BYTES = 2.5 * 1024 * 1024;

function calcAgeYears(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const born = new Date(`${dob.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(born.getTime())) return null;
  let age = today.getUTCFullYear() - born.getUTCFullYear();
  const m = today.getUTCMonth() - born.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < born.getUTCDate())) age -= 1;
  return age;
}

function fileNameFromPath(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

async function fetchStorageAttachment(
  admin: ReturnType<typeof createAdminClient>,
  bucket: "payment-proofs" | "chat-files",
  path: string,
): Promise<ExportAttachmentData> {
  const filename = fileNameFromPath(path);
  const lower = filename.toLowerCase();
  const isImageExt = /\.(jpe?g|png|webp)$/.test(lower);

  try {
    if (!isImageExt) {
      const { data: signed } = await admin.storage.from(bucket).createSignedUrl(path, 300);
      return {
        path,
        filename,
        bytes: null,
        downloadUrl: signed?.signedUrl ?? null,
        note: "Non-image file; download link valid 5 min",
      };
    }

    const { data: blob, error } = await admin.storage.from(bucket).download(path);
    if (error || !blob) {
      return { path, filename, bytes: null, note: "File unavailable in storage" };
    }

    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf.byteLength > MAX_EMBED_BYTES) {
      const { data: signed } = await admin.storage.from(bucket).createSignedUrl(path, 300);
      return {
        path,
        filename,
        bytes: null,
        downloadUrl: signed?.signedUrl ?? null,
        note: "Large image omitted from inline PDF preview",
      };
    }

    const kind = detectImageKind(buf);
    if (!kind) {
      const { data: signed } = await admin.storage.from(bucket).createSignedUrl(path, 300);
      return {
        path,
        filename,
        bytes: null,
        downloadUrl: signed?.signedUrl ?? null,
        note: "WebP/unsupported image format; use signed link",
      };
    }

    return { path, filename, bytes: buf };
  } catch {
    return { path, filename, bytes: null, note: "Unavailable during export" };
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(items.length, 1)) }, run));
  return results;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed.", 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonError("Missing authorization.", 401);

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const yatraId = body.yatraId?.trim();
  if (!yatraId) return jsonError("yatraId is required.", 400);

  const userClient = createUserClient(authHeader);
  const { data: authData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !authData.user) return jsonError("Unauthorized.", 401);
  const userId = authData.user.id;

  const admin = createAdminClient();

  try {
    // 1. Verify caller profile & owning organiser strictly server-side.
    const { data: callerProfile, error: profErr } = await admin
      .from("profiles")
      .select("id, role, account_status, full_name")
      .eq("id", userId)
      .maybeSingle();

    if (profErr || !callerProfile || callerProfile.account_status !== "active") {
      return jsonError("Account is inactive or blocked.", 403);
    }

    const { data: organiser, error: orgErr } = await admin
      .from("organisers")
      .select("id, profile_id, organiser_name, business_name, email, mobile, verification_status, account_status")
      .eq("profile_id", userId)
      .maybeSingle();

    if (orgErr || !organiser || organiser.account_status !== "active") {
      return jsonError("Active organiser account required.", 403);
    }

    // 2. Load Yatra & validate ownership, completion status, and 72-hour retention window.
    const { data: yatra, error: yErr } = await admin
      .from("yatras")
      .select(
        "id, name, organiser_id, status, departure_date, return_date, total_seats, completed_at, data_deletion_at, temp_data_deleted_at, starting_city_id, destination_id",
      )
      .eq("id", yatraId)
      .maybeSingle();

    if (yErr || !yatra) return jsonError("Yatra not found.", 404);
    if (yatra.organiser_id !== organiser.id) {
      return jsonError("Only the organiser who owns this Yatra can export its data.", 403);
    }
    if (yatra.status !== "completed") {
      return jsonError("Yatra data export is available only after completion.", 400);
    }
    if (yatra.temp_data_deleted_at) {
      return jsonError("Export window expired: temporary Yatra data has already been permanently deleted.", 410);
    }

    const deletionDeadline =
      yatra.data_deletion_at ??
      (yatra.completed_at
        ? new Date(new Date(yatra.completed_at).getTime() + 72 * 60 * 60 * 1000).toISOString()
        : null);

    if (!deletionDeadline || new Date(deletionDeadline).getTime() <= Date.now()) {
      return jsonError("The 72-hour export window has expired.", 410);
    }

    const [{ data: startCity }, { data: dest }, { data: bookings }, { data: payments }, { data: thread }] =
      await Promise.all([
        admin.from("cities").select("name, state").eq("id", yatra.starting_city_id).maybeSingle(),
        admin.from("destinations").select("name, state").eq("id", yatra.destination_id).maybeSingle(),
        admin
          .from("bookings")
          .select("id, user_id, payment_id, status, created_at")
          .eq("yatra_id", yatraId)
          .eq("status", "confirmed")
          .order("created_at", { ascending: true }),
        admin
          .from("payments")
          .select(
            "id, user_id, amount, status, provider, receipt_number, transaction_reference, proof_path, verification_status, verified_at, verified_by, verification_note, created_at",
          )
          .eq("yatra_id", yatraId)
          .order("created_at", { ascending: true }),
        admin.from("chat_threads").select("id").eq("yatra_id", yatraId).maybeSingle(),
      ]);

    // 3. Load all chronological chat messages cleanly via pagination for large Yatras.
    type RawMsg = {
      id: string;
      sender_id: string;
      body: string;
      attachment_path: string | null;
      is_announcement: boolean;
      is_pinned: boolean;
      created_at: string;
    };
    const allMessages: RawMsg[] = [];
    if (thread?.id) {
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data: msgChunk, error: msgErr } = await admin
          .from("chat_messages")
          .select("id, sender_id, body, attachment_path, is_announcement, is_pinned, created_at")
          .eq("thread_id", thread.id)
          .order("created_at", { ascending: true })
          .range(from, from + pageSize - 1);
        if (msgErr) throw msgErr;
        if (!msgChunk || msgChunk.length === 0) break;
        allMessages.push(...(msgChunk as RawMsg[]));
        if (msgChunk.length < pageSize) break;
        from += pageSize;
      }
    }

    // 4. Resolve participant & sender profiles strictly to permitted export fields.
    const userIds = Array.from(
      new Set<string>([
        ...(bookings ?? []).map((b) => b.user_id as string),
        ...(payments ?? []).map((p) => p.user_id as string),
        ...(payments ?? []).map((p) => p.verified_by as string).filter(Boolean),
        ...allMessages.map((m) => m.sender_id),
      ]),
    );

    const [{ data: profilesData }, { data: extraProfilesData }] = userIds.length
      ? await Promise.all([
          admin.from("profiles").select("id, full_name, phone").in("id", userIds),
          admin.from("user_profiles").select("user_id, date_of_birth").in("user_id", userIds),
        ])
      : [{ data: [] }, { data: [] }];

    const profileMap = new Map(
      (profilesData ?? []).map((p) => [
        p.id as string,
        { fullName: (p.full_name as string | null) ?? "Traveller", phone: (p.phone as string | null) ?? null },
      ]),
    );
    const dobMap = new Map(
      (extraProfilesData ?? []).map((u) => [u.user_id as string, (u.date_of_birth as string | null) ?? null]),
    );
    const paymentById = new Map((payments ?? []).map((p) => [p.id as string, p]));

    // 5. Fetch payment screenshots & chat attachments with bounded concurrency.
    const proofPaths = Array.from(
      new Set((payments ?? []).map((p) => p.proof_path as string | null).filter((x): x is string => Boolean(x))),
    );
    const chatPaths = Array.from(
      new Set(allMessages.map((m) => m.attachment_path).filter((x): x is string => Boolean(x))),
    );

    const [resolvedProofs, resolvedChatAttachments] = await Promise.all([
      mapWithConcurrency(proofPaths, 4, (path) => fetchStorageAttachment(admin, "payment-proofs", path)),
      mapWithConcurrency(chatPaths, 4, (path) => fetchStorageAttachment(admin, "chat-files", path)),
    ]);

    const proofAttachmentMap = new Map(resolvedProofs.map((a) => [a.path, a]));
    const chatAttachmentMap = new Map(resolvedChatAttachments.map((a) => [a.path, a]));

    const participantRows: ExportParticipantRow[] = (bookings ?? []).map((b) => {
      const uid = b.user_id as string;
      const prof = profileMap.get(uid);
      const dob = dobMap.get(uid) ?? null;
      const linkedPay = b.payment_id ? paymentById.get(b.payment_id as string) : null;
      return {
        fullName: prof?.fullName ?? "Traveller",
        phone: prof?.phone ?? null,
        dob,
        ageYears: calcAgeYears(dob),
        bookingStatus: b.status as string,
        paymentVerificationStatus: (linkedPay?.verification_status as string | undefined) ?? "unverified",
        confirmedAt: b.created_at as string,
      };
    });

    const paymentRows: ExportPaymentRow[] = (payments ?? []).map((p) => {
      const uid = p.user_id as string;
      const verifierId = p.verified_by as string | null;
      const proofPath = (p.proof_path as string | null) ?? null;
      return {
        id: p.id as string,
        travellerName: profileMap.get(uid)?.fullName ?? "Traveller",
        amount: Number(p.amount ?? 0),
        status: p.status as string,
        provider: p.provider as string,
        receiptNumber: (p.receipt_number as string | null) ?? null,
        transactionReference: (p.transaction_reference as string | null) ?? null,
        verificationStatus: (p.verification_status as string) ?? "unverified",
        verifiedAt: (p.verified_at as string | null) ?? null,
        verifiedByName: verifierId ? (profileMap.get(verifierId)?.fullName ?? "Organiser") : null,
        verificationNote: (p.verification_note as string | null) ?? null,
        createdAt: p.created_at as string,
        attachment: proofPath ? proofAttachmentMap.get(proofPath) ?? null : null,
      };
    });

    const messageRows: ExportChatMessageRow[] = allMessages.map((m) => {
      const isOrg = m.sender_id === organiser.profile_id;
      return {
        id: m.id,
        senderName: isOrg ? organiser.organiser_name : (profileMap.get(m.sender_id)?.fullName ?? "Participant"),
        isOrganiser: isOrg,
        body: m.body ?? "",
        isAnnouncement: Boolean(m.is_announcement),
        isPinned: Boolean(m.is_pinned),
        createdAt: m.created_at,
        attachment: m.attachment_path ? chatAttachmentMap.get(m.attachment_path) ?? null : null,
      };
    });

    const exportedAt = new Date().toISOString();
    const startLabel = startCity
      ? [startCity.name, startCity.state].filter(Boolean).join(", ")
      : "Unknown";
    const destLabel = dest ? [dest.name, dest.state].filter(Boolean).join(", ") : "Unknown";

    const pdfBytes = await buildYatraExportPdf(pdfLib, {
      yatra: {
        id: yatra.id as string,
        name: yatra.name as string,
        startingCity: startLabel,
        destination: destLabel,
        departureDate: yatra.departure_date as string,
        returnDate: yatra.return_date as string,
        totalSeats: Number(yatra.total_seats ?? 0),
        confirmedParticipants: participantRows.length,
        completedAt: (yatra.completed_at as string | null) ?? null,
        deletionDeadline,
        organiserName: organiser.organiser_name as string,
        businessName: (organiser.business_name as string | null) ?? null,
        organiserContact: [organiser.mobile, organiser.email].filter(Boolean).join(" | ") || null,
        organiserVerificationStatus: (organiser.verification_status as string) ?? "unverified",
      },
      exportedAt,
      participants: participantRows,
      payments: paymentRows,
      messages: messageRows,
    });

    const safeSlug = String(yatra.name || "yatra")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "yatra";
    const fileName = `jainverse-${safeSlug}-export.pdf`;
    const storagePath = `${organiser.id}/${yatra.id}/export-${Date.now()}.pdf`;

    const { error: uploadErr } = await admin.storage
      .from("yatra-exports")
      .upload(storagePath, pdfBytes, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadErr) {
      return jsonError(`Could not store generated PDF: ${uploadErr.message}`, 500);
    }

    const verifiedCount = paymentRows.filter((p) => p.verificationStatus === "verified").length;
    const totalAmount = paymentRows
      .filter((p) => p.status === "successful")
      .reduce((acc, p) => acc + p.amount, 0);

    await admin.from("yatra_exports").insert({
      yatra_id: yatra.id,
      organiser_id: organiser.id,
      exported_by: userId,
      storage_path: storagePath,
      participant_count: participantRows.length,
      verified_payments_count: verifiedCount,
      total_payment_amount: totalAmount,
      message_count: messageRows.length,
    });

    await admin.from("audit_logs").insert({
      actor_id: userId,
      action: "export_yatra_data",
      entity_type: "yatra",
      entity_id: yatra.id,
      payload: {
        participant_count: participantRows.length,
        payment_count: paymentRows.length,
        message_count: messageRows.length,
      },
    });

    const { data: signedData, error: signErr } = await admin.storage
      .from("yatra-exports")
      .createSignedUrl(storagePath, 300, { download: fileName });

    if (signErr || !signedData?.signedUrl) {
      return jsonError("PDF generated but signed download URL could not be created.", 500);
    }

    return jsonResponse({
      signedUrl: signedData.signedUrl,
      fileName,
      expiresInSeconds: 300,
      exportedAt,
      deletionDeadline,
      summary: {
        participants: participantRows.length,
        verifiedPayments: verifiedCount,
        totalPayments: paymentRows.length,
        totalPaymentAmount: totalAmount,
        messages: messageRows.length,
      },
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to generate Yatra PDF export.", 500);
  }
});
