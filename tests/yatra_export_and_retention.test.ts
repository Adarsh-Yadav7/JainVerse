import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import * as pdfLib from "pdf-lib";
import {
  buildRetentionNotificationCopy,
  canExportYatraData,
  computeDeletionDeadline,
  formatIstSchedule,
  formatRemainingRetentionTime,
} from "../packages/shared/src/retention.ts";
import {
  buildYatraExportPdf,
  detectImageKind,
  sanitizePdfText,
  type PdfLibLike,
} from "../supabase/functions/_shared/yatra-export-pdf.ts";

const root = resolve(import.meta.dirname, "..");

// Valid 1x1 transparent PNG bytes for real image embedding test.
const SAMPLE_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

test("72-hour retention deadline, countdown, IST formatting, and export gate behave accurately", () => {
  const completedAt = "2026-12-12T12:30:00.000Z"; // 12 Dec 2026, 6:00 PM IST
  const deadline = computeDeletionDeadline(completedAt);
  assert.equal(deadline.toISOString(), "2026-12-15T12:30:00.000Z"); // 15 Dec 2026, 6:00 PM IST

  const ist = formatIstSchedule(deadline);
  assert.equal(ist.dateLabel, "15 December 2026");
  assert.equal(ist.timeLabel, "6:00 PM");

  // 2 days, 5 hours remaining
  const twoDaysFiveHoursBefore = new Date(deadline.getTime() - (2 * 24 + 5) * 3600 * 1000);
  const rem = formatRemainingRetentionTime(deadline.toISOString(), twoDaysFiveHoursBefore);
  assert.equal(rem.expired, false);
  assert.equal(rem.label, "2 days, 5 hours");

  // Allowed before deadline, blocked after deadline or once deleted
  assert.equal(
    canExportYatraData({
      status: "completed",
      completedAt,
      dataDeletionAt: deadline.toISOString(),
      now: twoDaysFiveHoursBefore,
    }).allowed,
    true,
  );
  assert.equal(
    canExportYatraData({
      status: "published",
      completedAt: null,
      dataDeletionAt: null,
      now: twoDaysFiveHoursBefore,
    }).allowed,
    false,
  );
  assert.equal(
    canExportYatraData({
      status: "completed",
      completedAt,
      dataDeletionAt: deadline.toISOString(),
      now: new Date(deadline.getTime() + 1000),
    }).allowed,
    false,
  );
  assert.equal(
    canExportYatraData({
      status: "completed",
      completedAt,
      dataDeletionAt: deadline.toISOString(),
      tempDataDeletedAt: "2026-12-15T12:35:00.000Z",
      now: twoDaysFiveHoursBefore,
    }).allowed,
    false,
  );
});

test("retention notification templates match all four exact lifecycle messages", () => {
  const deadline = "2026-12-15T12:30:00.000Z"; // 15 December 2026, 6:00 PM IST

  const completed = buildRetentionNotificationCopy("completed_notice", "Palitana Yatra", deadline);
  assert.equal(
    completed.body,
    "Your Yatra Palitana Yatra has been completed. Its payment screenshots and group chat data will be permanently deleted on 15 December 2026 at 6:00 PM. Export your Yatra data before then if you wish to keep a copy.",
  );

  const rem24 = buildRetentionNotificationCopy("reminder_24h", "Palitana Yatra", deadline);
  assert.equal(
    rem24.body,
    "Reminder: Data related to Palitana Yatra will be permanently deleted tomorrow at 6:00 PM. Export your Yatra data before the deadline if required.",
  );

  const rem3 = buildRetentionNotificationCopy("reminder_3h", "Palitana Yatra", deadline);
  assert.equal(
    rem3.body,
    "Final reminder: Payment screenshots and group chat data related to Palitana Yatra will be permanently deleted in 3 hours. Export your data now if you wish to retain a copy.",
  );

  const deleted = buildRetentionNotificationCopy("deleted_notice", "Palitana Yatra");
  assert.equal(
    deleted.body,
    "Temporary data related to Palitana Yatra has been permanently deleted as scheduled.",
  );
});

test("PDF generator handles empty Yatras, Unicode text, embedded images, and large multi-page exports", async () => {
  assert.equal(sanitizePdfText("Paid ₹5,500 → Confirmed 🙏"), "Paid Rs. 5,500 -> Confirmed");
  assert.equal(detectImageKind(SAMPLE_PNG_BYTES), "png");
  assert.equal(detectImageKind(Uint8Array.from([1, 2, 3, 4])), null);

  // 1. Edge case: completed Yatra with zero participants, zero payment proofs, zero chat messages
  const emptyPdf = await buildYatraExportPdf(pdfLib as unknown as PdfLibLike, {
    yatra: {
      id: "00000000-0000-0000-0000-000000000001",
      name: "Quiet Tirth Yatra",
      startingCity: "Indore, Madhya Pradesh",
      destination: "Sonagiri, Madhya Pradesh",
      departureDate: "2026-12-01",
      returnDate: "2026-12-03",
      totalSeats: 40,
      confirmedParticipants: 0,
      completedAt: "2026-12-04T10:00:00.000Z",
      deletionDeadline: "2026-12-07T10:00:00.000Z",
      organiserName: "Shri Sangh",
      businessName: null,
      organiserContact: null,
      organiserVerificationStatus: "verified",
    },
    exportedAt: "2026-12-05T10:00:00.000Z",
    participants: [],
    payments: [],
    messages: [],
  });
  const emptyDoc = await pdfLib.PDFDocument.load(emptyPdf);
  assert.equal(Buffer.from(emptyPdf.slice(0, 5)).toString("ascii"), "%PDF-");
  assert.ok(emptyDoc.getPageCount() >= 1);

  // 2. Large Yatra stress test: 140 participants, mixed verified/unverified proofs, PNG embed, missing attachment, 350 chronological messages
  const participants = Array.from({ length: 140 }, (_, i) => ({
    fullName: `Traveller ${i + 1}`,
    phone: `+919800000${String(i).padStart(3, "0")}`,
    dob: "1995-05-10",
    ageYears: 31,
    bookingStatus: "confirmed",
    paymentVerificationStatus: i % 2 === 0 ? "verified" : "unverified",
    confirmedAt: "2026-12-01T08:00:00.000Z",
  }));

  const payments = [
    {
      id: "pay-1",
      travellerName: "Traveller 1",
      amount: 5500,
      status: "successful",
      provider: "qr",
      receiptNumber: "JY261201ABC123",
      transactionReference: "UTR99887766",
      verificationStatus: "verified",
      verifiedAt: "2026-12-01T09:00:00.000Z",
      verifiedByName: "Shri Sangh",
      verificationNote: "Matched bank statement",
      createdAt: "2026-12-01T08:00:00.000Z",
      attachment: { path: "u1/proof.png", filename: "proof.png", bytes: SAMPLE_PNG_BYTES },
    },
    {
      id: "pay-2",
      travellerName: "Traveller 2",
      amount: 5500,
      status: "successful",
      provider: "qr",
      receiptNumber: "JY261201DEF456",
      transactionReference: null,
      verificationStatus: "unverified",
      verifiedAt: null,
      verifiedByName: null,
      verificationNote: null,
      createdAt: "2026-12-01T08:15:00.000Z",
      attachment: {
        path: "u2/missing.jpg",
        filename: "missing.jpg",
        bytes: null,
        note: "File unavailable in storage",
      },
    },
  ];

  const messages = Array.from({ length: 350 }, (_, i) => ({
    id: `msg-${i}`,
    senderName: i % 10 === 0 ? "Shri Sangh" : `Traveller ${(i % 20) + 1}`,
    isOrganiser: i % 10 === 0,
    body: i % 15 === 0 ? `Announcement #${i}: Bus departs at 6 AM 🙏` : `Message #${i}: Jai Jinendra ₹500`,
    isAnnouncement: i % 15 === 0,
    isPinned: i === 0,
    createdAt: new Date(Date.UTC(2026, 11, 1, 8, i % 60)).toISOString(),
    attachment:
      i === 1
        ? { path: "t1/photo.png", filename: "photo.png", bytes: SAMPLE_PNG_BYTES }
        : i === 2
          ? {
              path: "t1/itinerary.pdf",
              filename: "itinerary.pdf",
              bytes: null,
              downloadUrl: "https://example.com/signed.pdf",
              note: "Non-image file",
            }
          : null,
  }));

  const largePdf = await buildYatraExportPdf(pdfLib as unknown as PdfLibLike, {
    yatra: {
      id: "00000000-0000-0000-0000-000000000002",
      name: "Sammed Shikharji Mega Yatra 🙏",
      startingCity: "Mumbai, Maharashtra",
      destination: "Sammed Shikharji, Jharkhand",
      departureDate: "2026-12-10",
      returnDate: "2026-12-15",
      totalSeats: 150,
      confirmedParticipants: 140,
      completedAt: "2026-12-15T12:30:00.000Z",
      deletionDeadline: "2026-12-18T12:30:00.000Z",
      organiserName: "Shri Sangh",
      businessName: "Jain Yatra Trust",
      organiserContact: "+919999999999",
      organiserVerificationStatus: "verified",
    },
    exportedAt: "2026-12-16T06:00:00.000Z",
    participants,
    payments,
    messages,
  });

  const largeDoc = await pdfLib.PDFDocument.load(largePdf);
  assert.ok(largeDoc.getPageCount() > 10, `Expected >10 pages, got ${largeDoc.getPageCount()}`);
});

test("012 migration & edge functions enforce privacy, retention, and financial record preservation", () => {
  const sql = readFileSync(
    resolve(root, "supabase/migrations/012_yatra_export_and_retention.sql"),
    "utf8",
  );
  assert.match(sql, /'payment-proofs',\s*'payment-proofs',\s*false/);
  assert.match(sql, /'yatra-exports',\s*'yatra-exports',\s*false/);
  assert.match(sql, /completed_at \+ interval '72 hours'/);
  assert.match(sql, /delete from public\.chat_messages cm/);
  assert.match(sql, /update public\.payments[\s\S]*set proof_path = null,\s*proof_deleted_at = now\(\)/);
  assert.equal(/delete from public\.payments/i.test(sql), false);
  assert.equal(/delete from public\.bookings/i.test(sql), false);
  assert.equal(/delete from public\.reviews/i.test(sql), false);
  assert.equal(/delete from public\.organiser_yatra_galleries/i.test(sql), false);

  const exportFn = readFileSync(
    resolve(root, "supabase/functions/export-yatra-data/index.ts"),
    "utf8",
  );
  assert.match(exportFn, /yatra\.organiser_id !== organiser\.id/);
  assert.match(exportFn, /createSignedUrl/);
  assert.equal(/getPublicUrl/.test(exportFn), false);

  const m021 = readFileSync(
    resolve(root, "supabase/migrations/021_delete_expired_chat_threads.sql"),
    "utf8",
  );
  assert.match(m021, /delete from public\.chat_threads/i);
  assert.match(m021, /list_organiser_group_chats/);
  assert.match(m021, /y\.temp_data_deleted_at is null/);
  assert.match(m021, /chat_threads_select/);
});

