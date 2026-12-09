// deno-lint-ignore no-explicit-any
export type PdfRgbColor = any;

export type PdfFontLike = {
  widthOfTextAtSize: (text: string, size: number) => number;
};

export type PdfImageLike = {
  width: number;
  height: number;
};

export type PdfPageLike = {
  getSize: () => { width: number; height: number };
  drawRectangle: (opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    color?: PdfRgbColor;
    borderColor?: PdfRgbColor;
    borderWidth?: number;
  }) => void;
  drawLine: (opts: {
    start: { x: number; y: number };
    end: { x: number; y: number };
    thickness?: number;
    color?: PdfRgbColor;
  }) => void;
  drawText: (
    text: string,
    // deno-lint-ignore no-explicit-any
    opts: { x: number; y: number; size: number; font: any; color?: PdfRgbColor },
  ) => void;
  drawImage: (
    // deno-lint-ignore no-explicit-any
    image: any,
    opts: { x: number; y: number; width: number; height: number },
  ) => void;
};

export type PdfDocLike = {
  addPage: (size?: [number, number]) => PdfPageLike;
  getPages: () => PdfPageLike[];
  embedFont: (font: string) => Promise<PdfFontLike>;
  embedPng: (bytes: Uint8Array) => Promise<PdfImageLike>;
  embedJpg: (bytes: Uint8Array) => Promise<PdfImageLike>;
  save: () => Promise<Uint8Array>;
};

export type PdfLibLike = {
  PDFDocument: { create: () => Promise<PdfDocLike> };
  StandardFonts: { Helvetica: string; HelveticaBold: string };
  rgb: (r: number, g: number, b: number) => PdfRgbColor;
};

export type ExportAttachmentData = {
  path: string;
  filename: string;
  bytes?: Uint8Array | null;
  downloadUrl?: string | null;
  note?: string | null;
};

export type ExportParticipantRow = {
  fullName: string;
  phone: string | null;
  dob: string | null;
  ageYears: number | null;
  bookingStatus: string;
  paymentVerificationStatus: string;
  confirmedAt: string;
};

export type ExportPaymentRow = {
  id: string;
  travellerName: string;
  amount: number;
  status: string;
  provider: string;
  receiptNumber: string | null;
  transactionReference: string | null;
  verificationStatus: "verified" | "unverified" | "rejected" | string;
  verifiedAt: string | null;
  verifiedByName: string | null;
  verificationNote: string | null;
  createdAt: string;
  attachment?: ExportAttachmentData | null;
};

export type ExportChatMessageRow = {
  id: string;
  senderName: string;
  isOrganiser: boolean;
  body: string;
  isAnnouncement: boolean;
  isPinned: boolean;
  createdAt: string;
  attachment?: ExportAttachmentData | null;
};

export type YatraExportPdfPayload = {
  yatra: {
    id: string;
    name: string;
    startingCity: string;
    destination: string;
    departureDate: string;
    returnDate: string;
    totalSeats: number;
    confirmedParticipants: number;
    completedAt: string | null;
    deletionDeadline: string | null;
    organiserName: string;
    businessName: string | null;
    organiserContact: string | null;
    organiserVerificationStatus: string;
  };
  exportedAt: string;
  participants: ExportParticipantRow[];
  payments: ExportPaymentRow[];
  messages: ExportChatMessageRow[];
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_LIMIT = 56;

export function sanitizePdfText(raw: string | null | undefined, singleLine = false): string {
  if (!raw) return "";
  let s = String(raw)
    .replace(/₹/g, "Rs. ")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/[•·]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/✓/g, "OK");

  if (singleLine) {
    s = s.replace(/[\r\n\t]+/g, " ");
  } else {
    s = s.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\t/g, " ");
  }

  let out = "";
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (ch === "\n" && !singleLine) {
      out += "\n";
    } else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
    }
  }
  const cleaned = out.replace(/ {2,}/g, " ").trim();
  if (!cleaned && raw.trim()) return "[non-Latin text]";
  return cleaned;
}

function formatIst(iso: string | null | undefined): string {
  if (!iso) return "-";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return sanitizePdfText(iso, true);
  const dateStr = dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const timeStr = dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  return sanitizePdfText(`${dateStr}, ${timeStr} IST`, true);
}

function formatDdmmyyyy(isoDate: string | null | undefined): string {
  if (!isoDate) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return sanitizePdfText(isoDate, true);
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function detectImageKind(bytes: Uint8Array | null | undefined): "jpg" | "png" | null {
  if (!bytes || bytes.length < 8) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  return null;
}

function wrapLines(
  text: string,
  font: PdfFontLike,
  size: number,
  maxWidth: number,
  maxLines?: number,
): string[] {
  const normalized = sanitizePdfText(text, false);
  if (!normalized) return ["-"];

  const paragraphs = normalized.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) <= maxWidth) {
          current = word;
        } else {
          // Hard split long token/URL cleanly
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
      if (maxLines && lines.length >= maxLines) break;
    }
    if (current && (!maxLines || lines.length < maxLines)) {
      lines.push(current);
    }
    if (maxLines && lines.length >= maxLines) break;
  }

  if (maxLines && lines.length > maxLines) {
    lines.length = maxLines;
  }
  return lines.length ? lines : ["-"];
}

export async function buildYatraExportPdf(
  pdfLib: PdfLibLike,
  payload: YatraExportPdfPayload,
): Promise<Uint8Array> {
  const doc = await pdfLib.PDFDocument.create();
  const fontRegular = await doc.embedFont(pdfLib.StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(pdfLib.StandardFonts.HelveticaBold);

  const cPurple = pdfLib.rgb(0.36, 0.13, 0.71);
  const cPurpleSoft = pdfLib.rgb(0.95, 0.92, 0.99);
  const cInk = pdfLib.rgb(0.11, 0.13, 0.18);
  const cMuted = pdfLib.rgb(0.42, 0.45, 0.52);
  const cLine = pdfLib.rgb(0.86, 0.88, 0.92);
  const cBgSoft = pdfLib.rgb(0.97, 0.98, 0.99);
  const cWhite = pdfLib.rgb(1, 1, 1);
  const cGreen = pdfLib.rgb(0.08, 0.48, 0.24);
  const cGreenSoft = pdfLib.rgb(0.91, 0.98, 0.93);
  const cAmber = pdfLib.rgb(0.66, 0.36, 0.04);
  const cAmberSoft = pdfLib.rgb(0.99, 0.95, 0.87);
  const cRed = pdfLib.rgb(0.72, 0.14, 0.16);
  const cRedSoft = pdfLib.rgb(0.99, 0.92, 0.92);

  let page: PdfPageLike = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - 42;

  const drawNewPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    page.drawText(sanitizePdfText(`JainVerse Export - ${payload.yatra.name}`, true), {
      x: MARGIN,
      y: PAGE_H - 28,
      size: 8.5,
      font: fontBold,
      color: cMuted,
    });
    page.drawLine({
      start: { x: MARGIN, y: PAGE_H - 34 },
      end: { x: PAGE_W - MARGIN, y: PAGE_H - 34 },
      thickness: 0.6,
      color: cLine,
    });
    y = PAGE_H - 52;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_LIMIT) {
      drawNewPage();
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(34);
    y -= 6;
    page.drawRectangle({
      x: MARGIN,
      y: y - 20,
      width: CONTENT_W,
      height: 22,
      color: cPurpleSoft,
    });
    page.drawText(sanitizePdfText(title, true), {
      x: MARGIN + 8,
      y: y - 14,
      size: 11,
      font: fontBold,
      color: cPurple,
    });
    y -= 28;
  };

  const tryEmbedImage = async (bytes: Uint8Array | null | undefined): Promise<PdfImageLike | null> => {
    const kind = detectImageKind(bytes);
    if (!kind || !bytes) return null;
    try {
      return kind === "jpg" ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    } catch {
      return null;
    }
  };

  // --- Branded Cover Banner ---
  page.drawRectangle({
    x: MARGIN,
    y: y - 62,
    width: CONTENT_W,
    height: 66,
    color: cPurple,
  });
  page.drawText("JAINVERSE ORGANISER DATA EXPORT", {
    x: MARGIN + 14,
    y: y - 20,
    size: 9,
    font: fontBold,
    color: cPurpleSoft,
  });
  const titleLines = wrapLines(payload.yatra.name, fontBold, 16, CONTENT_W - 28, 1);
  page.drawText(titleLines[0] ?? "Yatra Data Export", {
    x: MARGIN + 14,
    y: y - 41,
    size: 16,
    font: fontBold,
    color: cWhite,
  });
  page.drawText("CONFIDENTIAL - Contains personal traveller & payment verification records", {
    x: MARGIN + 14,
    y: y - 56,
    size: 8.5,
    font: fontRegular,
    color: cPurpleSoft,
  });
  y -= 78;

  // --- E. Export Summary (top) ---
  const verifiedPayments = payload.payments.filter((p) => p.verificationStatus === "verified");
  const totalPaymentRecorded = payload.payments
    .filter((p) => p.status === "successful")
    .reduce((acc, row) => acc + Number(row.amount || 0), 0);

  drawSectionTitle("EXPORT SUMMARY");
  const summaryPairs: [string, string][] = [
    ["Yatra Name", payload.yatra.name],
    ["Export Date & Time", formatIst(payload.exportedAt)],
    ["Total Participants", String(payload.participants.length)],
    ["Total Verified Payments", `${verifiedPayments.length} of ${payload.payments.length}`],
    ["Total Payment Recorded", `Rs. ${totalPaymentRecorded.toLocaleString("en-IN")}`],
    ["Total Group Messages", String(payload.messages.length)],
    ["Data Deletion Deadline", formatIst(payload.yatra.deletionDeadline)],
  ];
  const summaryH = summaryPairs.length * 16 + 14;
  ensureSpace(summaryH + 6);
  page.drawRectangle({
    x: MARGIN,
    y: y - summaryH,
    width: CONTENT_W,
    height: summaryH,
    color: cBgSoft,
    borderColor: cLine,
    borderWidth: 0.8,
  });
  let sy = y - 15;
  for (const [k, v] of summaryPairs) {
    page.drawText(sanitizePdfText(k, true), { x: MARGIN + 10, y: sy, size: 9, font: fontBold, color: cMuted });
    page.drawText(sanitizePdfText(v, true), { x: MARGIN + 170, y: sy, size: 9, font: fontRegular, color: cInk });
    sy -= 16;
  }
  y -= summaryH + 12;

  // --- A. Yatra Information ---
  drawSectionTitle("A. YATRA INFORMATION");
  const orgDetails = [
    payload.yatra.organiserName,
    payload.yatra.businessName ? `(${payload.yatra.businessName})` : "",
    payload.yatra.organiserContact ? `- ${payload.yatra.organiserContact}` : "",
    `[${payload.yatra.organiserVerificationStatus}]`,
  ]
    .filter(Boolean)
    .join(" ");

  const yatraRows: [string, string][] = [
    ["Yatra Name", payload.yatra.name],
    ["Starting City", payload.yatra.startingCity],
    ["Destination", payload.yatra.destination],
    ["Departure Date", formatDdmmyyyy(payload.yatra.departureDate)],
    ["Return Date", formatDdmmyyyy(payload.yatra.returnDate)],
    ["Organiser Details", orgDetails],
    ["Seat Capacity", `${payload.yatra.confirmedParticipants} / ${payload.yatra.totalSeats} confirmed`],
    ["Completed Timestamp", formatIst(payload.yatra.completedAt)],
  ];
  for (const [k, v] of yatraRows) {
    const valLines = wrapLines(v, fontRegular, 9, CONTENT_W - 155);
    const rowH = Math.max(16, valLines.length * 12 + 4);
    ensureSpace(rowH);
    page.drawText(sanitizePdfText(k, true), { x: MARGIN + 6, y: y - 11, size: 9, font: fontBold, color: cMuted });
    let vy = y - 11;
    for (const ln of valLines) {
      page.drawText(ln, { x: MARGIN + 150, y: vy, size: 9, font: fontRegular, color: cInk });
      vy -= 12;
    }
    page.drawLine({
      start: { x: MARGIN, y: y - rowH },
      end: { x: PAGE_W - MARGIN, y: y - rowH },
      thickness: 0.4,
      color: cLine,
    });
    y -= rowH;
  }
  y -= 10;

  // --- B. Traveller Information ---
  drawSectionTitle(`B. CONFIRMED PARTICIPANTS (${payload.participants.length})`);
  const cols = [
    { label: "Traveller", x: MARGIN + 4, w: 118 },
    { label: "Phone", x: MARGIN + 124, w: 82 },
    { label: "DOB / Age", x: MARGIN + 208, w: 84 },
    { label: "Booking", x: MARGIN + 294, w: 58 },
    { label: "Pay Verify", x: MARGIN + 354, w: 66 },
    { label: "Confirmed Date", x: MARGIN + 422, w: 92 },
  ];

  const drawParticipantHeader = () => {
    ensureSpace(22);
    page.drawRectangle({ x: MARGIN, y: y - 18, width: CONTENT_W, height: 18, color: cInk });
    for (const col of cols) {
      page.drawText(col.label, { x: col.x, y: y - 13, size: 8, font: fontBold, color: cWhite });
    }
    y -= 20;
  };

  if (payload.participants.length === 0) {
    ensureSpace(20);
    page.drawText("No confirmed participants recorded for this Yatra.", {
      x: MARGIN + 4,
      y: y - 12,
      size: 9,
      font: fontRegular,
      color: cMuted,
    });
    y -= 22;
  } else {
    drawParticipantHeader();
    for (let idx = 0; idx < payload.participants.length; idx++) {
      const p = payload.participants[idx];
      const dobAge =
        p.dob && p.ageYears != null
          ? `${formatDdmmyyyy(p.dob)} (${p.ageYears}y)`
          : p.dob
            ? formatDdmmyyyy(p.dob)
            : p.ageYears != null
              ? `${p.ageYears} yrs`
              : "-";

      const nameLines = wrapLines(p.fullName, fontRegular, 8.2, cols[0].w - 4, 2);
      const rowH = Math.max(17, nameLines.length * 10.5 + 6);
      if (y - rowH < BOTTOM_LIMIT) {
        drawNewPage();
        drawParticipantHeader();
      }
      if (idx % 2 === 1) {
        page.drawRectangle({ x: MARGIN, y: y - rowH, width: CONTENT_W, height: rowH, color: cBgSoft });
      }
      let ny = y - 11;
      for (const ln of nameLines) {
        page.drawText(ln, { x: cols[0].x, y: ny, size: 8.2, font: fontRegular, color: cInk });
        ny -= 10.5;
      }
      page.drawText(sanitizePdfText(p.phone || "-", true).slice(0, 16), {
        x: cols[1].x,
        y: y - 11,
        size: 8.2,
        font: fontRegular,
        color: cInk,
      });
      page.drawText(sanitizePdfText(dobAge, true), {
        x: cols[2].x,
        y: y - 11,
        size: 8.2,
        font: fontRegular,
        color: cInk,
      });
      page.drawText(sanitizePdfText(p.bookingStatus, true), {
        x: cols[3].x,
        y: y - 11,
        size: 8.2,
        font: fontRegular,
        color: cInk,
      });
      page.drawText(sanitizePdfText(p.paymentVerificationStatus, true), {
        x: cols[4].x,
        y: y - 11,
        size: 8.2,
        font: fontBold,
        color: p.paymentVerificationStatus === "verified" ? cGreen : cAmber,
      });
      page.drawText(formatIst(p.confirmedAt), {
        x: cols[5].x,
        y: y - 11,
        size: 7.5,
        font: fontRegular,
        color: cMuted,
      });
      y -= rowH;
    }
  }
  y -= 12;

  // --- C. Payment Proofs ---
  drawSectionTitle(`C. PAYMENT PROOFS (${payload.payments.length})`);
  if (payload.payments.length === 0) {
    ensureSpace(20);
    page.drawText("No payment records or transaction screenshots uploaded for this Yatra.", {
      x: MARGIN + 4,
      y: y - 12,
      size: 9,
      font: fontRegular,
      color: cMuted,
    });
    y -= 24;
  } else {
    for (const pay of payload.payments) {
      const embeddedImg = await tryEmbedImage(pay.attachment?.bytes);
      let drawImgW = 0;
      let drawImgH = 0;
      if (embeddedImg) {
        const scale = Math.min(180 / embeddedImg.width, 125 / embeddedImg.height, 1);
        drawImgW = Math.max(24, embeddedImg.width * scale);
        drawImgH = Math.max(24, embeddedImg.height * scale);
      }

      const verifyNoteLines = pay.verificationNote
        ? wrapLines(`Organiser note: ${pay.verificationNote}`, fontRegular, 8.2, CONTENT_W - 24, 3)
        : [];
      const cardH = 74 + verifyNoteLines.length * 10.5 + (embeddedImg ? drawImgH + 14 : 20);
      ensureSpace(cardH + 8);

      const isVerified = pay.verificationStatus === "verified";
      const isRejected = pay.verificationStatus === "rejected";
      const badgeColor = isVerified ? cGreen : isRejected ? cRed : cAmber;
      const badgeBg = isVerified ? cGreenSoft : isRejected ? cRedSoft : cAmberSoft;
      const badgeText = isVerified ? "VERIFIED" : isRejected ? "REJECTED" : "UNVERIFIED";

      page.drawRectangle({
        x: MARGIN,
        y: y - cardH,
        width: CONTENT_W,
        height: cardH,
        color: cWhite,
        borderColor: cLine,
        borderWidth: 0.8,
      });

      page.drawText(sanitizePdfText(pay.travellerName, true), {
        x: MARGIN + 10,
        y: y - 16,
        size: 10,
        font: fontBold,
        color: cInk,
      });

      page.drawRectangle({ x: PAGE_W - MARGIN - 88, y: y - 21, width: 78, height: 15, color: badgeBg });
      page.drawText(badgeText, {
        x: PAGE_W - MARGIN - 82,
        y: y - 16.5,
        size: 8,
        font: fontBold,
        color: badgeColor,
      });

      const line2 = `Amount: Rs. ${Number(pay.amount).toLocaleString("en-IN")} | Payment Status: ${pay.status} | Method: ${pay.provider.toUpperCase()}`;
      page.drawText(sanitizePdfText(line2, true), {
        x: MARGIN + 10,
        y: y - 31,
        size: 8.5,
        font: fontRegular,
        color: cInk,
      });

      const refText = `Txn / Ref ID: ${pay.transactionReference || "-"} | Receipt: ${pay.receiptNumber || "-"}`;
      page.drawText(sanitizePdfText(refText, true), {
        x: MARGIN + 10,
        y: y - 44,
        size: 8.5,
        font: fontRegular,
        color: cMuted,
      });

      const verText = isVerified
        ? `Verified on ${formatIst(pay.verifiedAt)}${pay.verifiedByName ? ` by ${pay.verifiedByName}` : ""}`
        : `Verification status: ${pay.verificationStatus} (Submitted ${formatIst(pay.createdAt)})`;
      page.drawText(sanitizePdfText(verText, true), {
        x: MARGIN + 10,
        y: y - 57,
        size: 8.5,
        font: fontBold,
        color: badgeColor,
      });

      let cursorY = y - 70;
      for (const ln of verifyNoteLines) {
        page.drawText(ln, { x: MARGIN + 10, y: cursorY, size: 8.2, font: fontRegular, color: cMuted });
        cursorY -= 10.5;
      }

      if (embeddedImg) {
        page.drawImage(embeddedImg, {
          x: MARGIN + 10,
          y: cursorY - drawImgH,
          width: drawImgW,
          height: drawImgH,
        });
      } else {
        const proofLabel = pay.attachment?.path
          ? `Payment proof: ${pay.attachment.filename}${pay.attachment.note ? ` (${pay.attachment.note})` : ""}`
          : "Payment proof: No screenshot uploaded";
        page.drawText(sanitizePdfText(proofLabel, true), {
          x: MARGIN + 10,
          y: cursorY - 2,
          size: 8.2,
          font: fontRegular,
          color: cMuted,
        });
      }

      y -= cardH + 8;
    }
  }
  y -= 8;

  // --- D. Group Chat History ---
  drawSectionTitle(`D. GROUP CHAT HISTORY (${payload.messages.length} MESSAGES)`);
  if (payload.messages.length === 0) {
    ensureSpace(20);
    page.drawText("No group chat messages were posted in this Yatra group.", {
      x: MARGIN + 4,
      y: y - 12,
      size: 9,
      font: fontRegular,
      color: cMuted,
    });
    y -= 24;
  } else {
    for (const msg of payload.messages) {
      const tags: string[] = [];
      if (msg.isAnnouncement) tags.push("[ANNOUNCEMENT]");
      if (msg.isPinned) tags.push("[PINNED]");
      const headerLine = `${formatIst(msg.createdAt)} | ${msg.senderName}${msg.isOrganiser ? " (Organiser)" : ""} ${tags.join(" ")}`.trim();

      const bodyLines = msg.body?.trim()
        ? wrapLines(msg.body, fontRegular, 8.8, CONTENT_W - 18)
        : msg.attachment
          ? []
          : ["(Empty message)"];

      const embeddedImg = await tryEmbedImage(msg.attachment?.bytes);
      let imgW = 0;
      let imgH = 0;
      if (embeddedImg) {
        const scale = Math.min(180 / embeddedImg.width, 120 / embeddedImg.height, 1);
        imgW = Math.max(24, embeddedImg.width * scale);
        imgH = Math.max(24, embeddedImg.height * scale);
      }

      const attachmentLines =
        !embeddedImg && msg.attachment
          ? wrapLines(
              `Attachment: ${msg.attachment.filename}${msg.attachment.note ? ` (${msg.attachment.note})` : ""}${
                msg.attachment.downloadUrl ? ` - Link: ${msg.attachment.downloadUrl}` : ""
              }`,
              fontRegular,
              8,
              CONTENT_W - 18,
              3,
            )
          : [];

      const blockH =
        20 +
        bodyLines.length * 11 +
        (embeddedImg ? imgH + 10 : 0) +
        attachmentLines.length * 10.5;
      ensureSpace(blockH + 4);

      if (msg.isAnnouncement || msg.isPinned) {
        page.drawRectangle({
          x: MARGIN,
          y: y - blockH,
          width: CONTENT_W,
          height: blockH,
          color: cPurpleSoft,
          borderColor: cLine,
          borderWidth: 0.5,
        });
      }

      page.drawText(sanitizePdfText(headerLine, true), {
        x: MARGIN + 8,
        y: y - 12,
        size: 8.3,
        font: fontBold,
        color: msg.isOrganiser ? cPurple : cInk,
      });

      let my = y - 24;
      for (const ln of bodyLines) {
        page.drawText(ln, { x: MARGIN + 8, y: my, size: 8.8, font: fontRegular, color: cInk });
        my -= 11;
      }

      if (embeddedImg) {
        page.drawImage(embeddedImg, {
          x: MARGIN + 8,
          y: my - imgH + 4,
          width: imgW,
          height: imgH,
        });
      } else {
        for (const ln of attachmentLines) {
          page.drawText(ln, { x: MARGIN + 8, y: my, size: 8, font: fontRegular, color: cMuted });
          my -= 10.5;
        }
      }

      page.drawLine({
        start: { x: MARGIN, y: y - blockH },
        end: { x: PAGE_W - MARGIN, y: y - blockH },
        thickness: 0.35,
        color: cLine,
      });
      y -= blockH + 4;
    }
  }

  // --- Stamp Page Numbers on Every Page ---
  const pages = doc.getPages();
  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    const p = pages[i];
    p.drawLine({
      start: { x: MARGIN, y: 36 },
      end: { x: PAGE_W - MARGIN, y: 36 },
      thickness: 0.5,
      color: cLine,
    });
    p.drawText("JainVerse Yatra Data Archive - Handle with care", {
      x: MARGIN,
      y: 23,
      size: 8,
      font: fontRegular,
      color: cMuted,
    });
    p.drawText(`Page ${i + 1} of ${totalPages}`, {
      x: PAGE_W - MARGIN - 64,
      y: 23,
      size: 8,
      font: fontBold,
      color: cMuted,
    });
  }

  return await doc.save();
}

