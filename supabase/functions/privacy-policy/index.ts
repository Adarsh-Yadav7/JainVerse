import { createAdminClient } from "../_shared/supabase-admin.ts";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FALLBACK_SECTIONS: Array<{ heading: string; body: string }> = [
  {
    heading: "1. Overview",
    body: "JainVerse (package com.jainyatra.app) is a mobile platform that helps travellers discover pilgrimages and group journeys (Yatras) and connect with independent Yatra organisers. This Privacy Policy explains how JainVerse collects, uses, shares, secures, and retains personal and device data.",
  },
  {
    heading: "2. Personal and Device Information We Collect",
    body: "Depending on your role (Traveller or Organiser) and how you use JainVerse, we collect:\n• Account & Identity Data: Full name, mobile phone number, email address (optional for travellers, used for organiser/admin sign-in), date of birth (used to calculate age), home city, profile photograph, occupation category, and occupation details.\n• Yatra, Booking & Payment Data: Interest requests, approvals, confirmed bookings, receipt numbers, UPI payment screenshots (payment proofs), and optional UPI transaction/UTR references.\n• Communications: Group chat messages and photo attachments shared in confirmed Yatra group chats, as well as support requests and reports.\n• Organiser Information: Organiser name, business/sangh name, logo, description, public city, verification status, optional contact number, social/website links, and UPI/QR collection details.\n• Device & Technical Data: Push notification tokens (Expo/FCM/APNs), basic device/OS platform metadata, and diagnostic/audit logs required for security and reliability.",
  },
  {
    heading: "3. How We Use Information",
    body: "• Authenticate users via SMS OTP (Firebase Phone Auth / project verification) or staff credentials.\n• Maintain Traveller and Organiser profiles and enforce role-based access.\n• Enable Yatra discovery, interest requests, organiser approvals, payment proof verification, and manual group chat coordination.\n• Send essential booking, travel, and retention notifications.\n• Investigate complaints, moderation reports, fraud, or policy violations, and comply with applicable laws.",
  },
  {
    heading: "4. Public vs. Private Information",
    body: "Traveller phone numbers, email addresses, full dates of birth, and private account records are never displayed on public profiles. Organisers reviewing a Yatra request see calculated age, name, city, and occupation details as permitted by the app. Organiser public profiles display only public listing details, verification status, ratings/reviews, and designated public contact/social links.",
  },
  {
    heading: "5. Data Sharing & Third-Party Service Providers",
    body: "JainVerse does not sell your personal information. We share data only as needed to operate the service:\n• Independent Yatra Organisers: Relevant traveller details are shared with the specific organiser when you submit an interest request or payment proof for their Yatra.\n• Infrastructure & Service Providers: Supabase (database, authentication, and encrypted file storage), Google Firebase (SMS OTP phone verification), Expo / Google FCM / Apple APNs (push notification delivery), and place/autocomplete APIs for city/destination lookup.\n• Legal Authorities: Where required by applicable Indian law or lawful government request.",
  },
  {
    heading: "6. Data Security, Retention & Account Deletion",
    body: "• We use transport encryption (HTTPS/TLS), Supabase Row Level Security (RLS), and role-based access controls to protect your data.\n• Temporary post-Yatra files (payment proof screenshots and group chat threads/messages/attachments) are automatically and permanently deleted 72 hours after a Yatra is completed.\n• Booking, financial/receipt, grievance, audit, and legal consent records may be retained as required by applicable law.\n• You may request data correction or account deletion at any time via the in-app Contact Support screen or by emailing the support contact listed below.",
  },
  {
    heading: "7. Children & Minors",
    body: "Yatra age eligibility is governed by each Yatra's published age limits and applicable law. Where a minor uses JainVerse or participates in a Yatra, parent or legal guardian consent and supervision are required.",
  },
  {
    heading: "8. Changes to This Policy",
    body: "We may update this Privacy Policy from time to time. Material updates are published with a new version number and date, and users are notified in-app where required.",
  },
];

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  let version = "1.0.0";
  let updatedAt = "2026-12-17";
  let supportEmail = "jainverse1113@gmail.com";
  let supportPhone = "";
  let supportWhatsapp = "";

  try {
    const admin = createAdminClient();
    const [{ data: doc }, { data: settings }] = await Promise.all([
      admin
        .from("legal_documents")
        .select("version, updated_at")
        .eq("document_key", "privacy_policy")
        .eq("is_active", true)
        .maybeSingle(),
      admin
        .from("platform_settings")
        .select("support_email, support_phone, support_whatsapp")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (doc?.version) version = String(doc.version);
    if (doc?.updated_at) updatedAt = String(doc.updated_at).slice(0, 10);
    if (settings?.support_email?.trim()) supportEmail = settings.support_email.trim();
    if (settings?.support_phone?.trim()) supportPhone = settings.support_phone.trim();
    if (settings?.support_whatsapp?.trim()) supportWhatsapp = settings.support_whatsapp.trim();
  } catch {
    // Serve canonical fallback policy even if DB query is temporarily unavailable.
  }

  const sectionsHtml = FALLBACK_SECTIONS.map(
    (sec) => `
      <section class="card">
        <h2>${escapeHtml(sec.heading)}</h2>
        <p>${escapeHtml(sec.body).replace(/\n/g, "<br />")}</p>
      </section>
    `,
  ).join("\n");

  const contactItems = [
    supportEmail ? `<li><strong>Email:</strong> <a href="mailto:${escapeHtml(supportEmail)}">${escapeHtml(supportEmail)}</a></li>` : "",
    supportPhone ? `<li><strong>Phone:</strong> ${escapeHtml(supportPhone)}</li>` : "",
    supportWhatsapp ? `<li><strong>WhatsApp:</strong> ${escapeHtml(supportWhatsapp)}</li>` : "",
  ]
    .filter(Boolean)
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>JainVerse Privacy Policy</title>
  <style>
    :root {
      --primary: #6845B8;
      --deep: #38245F;
      --bg: #FAF7FF;
      --card: #FFFFFF;
      --text: #25212D;
      --muted: #6E6878;
      --border: #E9E6ED;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.65;
    }
    .wrap {
      max-width: 780px;
      margin: 0 auto;
      padding: 28px 18px 48px;
    }
    header {
      background: linear-gradient(180deg, #F2EDFA 0%, #FAF7FF 100%);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 22px 20px;
      margin-bottom: 18px;
    }
    .brand {
      display: inline-block;
      font-size: 12px;
      font-weight: 700;
      color: var(--primary);
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 4px 10px;
      margin-bottom: 10px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 26px;
      color: var(--deep);
      line-height: 1.25;
    }
    .meta {
      margin: 0;
      font-size: 13px;
      color: var(--muted);
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 14px;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 17px;
      color: var(--deep);
    }
    p, ul {
      margin: 0;
      font-size: 14.5px;
      color: var(--text);
    }
    ul {
      padding-left: 20px;
    }
    a {
      color: var(--primary);
    }
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <span class="brand">JainVerse · com.jainyatra.app</span>
      <h1>Privacy Policy</h1>
      <p class="meta">Version ${escapeHtml(version)} · Last updated: ${escapeHtml(updatedAt)}</p>
    </header>
    ${sectionsHtml}
    <section class="card">
      <h2>9. Contact &amp; Grievance Officer</h2>
      <p>For privacy inquiries, data access/correction, or account deletion requests, please use the in-app <strong>Contact Support</strong> screen or reach us at:</p>
      <ul style="margin-top: 8px;">
        ${contactItems}
      </ul>
    </section>
  </main>
</body>
</html>`;

  return new Response(req.method === "HEAD" ? null : html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
});
