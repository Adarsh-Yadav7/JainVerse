import { createAdminClient } from "../_shared/supabase-admin.ts";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  let supportEmail = "aadishsanghvi1008@gmail.com";
  let supportPhone = "";
  let supportWhatsapp = "";

  try {
    const admin = createAdminClient();
    const { data: settings } = await admin
      .from("platform_settings")
      .select("support_email, support_phone, support_whatsapp")
      .eq("id", 1)
      .maybeSingle();

    if (settings?.support_email?.trim()) supportEmail = settings.support_email.trim();
    if (settings?.support_phone?.trim()) supportPhone = settings.support_phone.trim();
    if (settings?.support_whatsapp?.trim()) supportWhatsapp = settings.support_whatsapp.trim();
  } catch {
    // Serve configured fallback contact details if DB lookup is temporarily unavailable.
  }

  const baseUrl = "https://foggmrkwkqjziqxrrbtv.supabase.co/functions/v1";
  const privacyUrl = `${baseUrl}/privacy-policy`;
  const deletionUrl = `${baseUrl}/account-deletion`;

  const contactItems = [
    supportEmail
      ? `<li><strong>Email:</strong> <a href="mailto:${escapeHtml(supportEmail)}?subject=JainVerse%20Support%20Request">${escapeHtml(supportEmail)}</a></li>`
      : "",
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
  <title>JainVerse Support</title>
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
      max-width: 760px;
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
    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
    }
    .brand-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 700;
      color: var(--deep);
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 6px 11px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 25px;
      color: var(--deep);
      line-height: 1.25;
    }
    .meta {
      margin: 0;
      font-size: 13.5px;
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
    p, ul, ol {
      margin: 0;
      font-size: 14.5px;
      color: var(--text);
    }
    ul, ol {
      padding-left: 20px;
    }
    li + li {
      margin-top: 6px;
    }
    a {
      color: var(--primary);
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 10px;
    }
    .btn {
      display: inline-block;
      padding: 8px 14px;
      border-radius: 10px;
      background: #F2EDFA;
      border: 1px solid var(--border);
      color: var(--deep);
      font-size: 13.5px;
      font-weight: 600;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <div class="brand-row">
        <span class="brand-badge">
          <svg width="24" height="19" viewBox="0 0 36 28" fill="none" aria-hidden="true">
            <path d="M18 3C15.1 8.5 14.3 14.2 18 21.2C21.7 14.2 20.9 8.5 18 3Z" stroke="#6845B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M18 21.2C13.2 16.8 9.7 12.2 8.4 7.4C7.9 13.7 11.4 19.3 18 21.2Z" stroke="#6845B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M18 21.2C22.8 16.8 26.3 12.2 27.6 7.4C28.1 13.7 24.6 19.3 18 21.2Z" stroke="#6845B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M18 22.4C11.6 21.6 6.2 18.8 3.2 14.2C4.6 20.8 10.6 25 18 25C25.4 25 31.4 20.8 32.8 14.2C29.8 18.8 24.4 21.6 18 22.4Z" stroke="#6845B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          JainVerse · com.jainyatra.app
        </span>
      </div>
      <h1>JainVerse Support</h1>
      <p class="meta">Help with registration, Yatras, bookings, technical issues, privacy, and account deletion.</p>
    </header>

    <section class="card">
      <h2>Contact Support</h2>
      <p>Reach the JainVerse team directly using the contact details below, or open <strong>Profile → Contact Support</strong> inside the app:</p>
      <ul style="margin-top: 8px;">
        ${contactItems}
      </ul>
    </section>

    <section class="card">
      <h2>Account Registration &amp; Login</h2>
      <ul>
        <li>Travellers sign in using their 10-digit Indian mobile number and OTP verification.</li>
        <li>If you do not receive an OTP, check your network connection, wait 30 seconds, and tap resend.</li>
        <li>Organiser accounts are provisioned directly by JainVerse Admin and sign in with their registered email and password.</li>
      </ul>
    </section>

    <section class="card">
      <h2>Yatra Interest, Bookings &amp; Payments</h2>
      <ul>
        <li>Expressing interest in a Yatra does not confirm a seat. Independent organisers review requests and approve travellers before payment.</li>
        <li>Review the Yatra itinerary, food &amp; dietary disclosures, and organiser cancellation/refund terms before making payment.</li>
        <li>Group membership is managed by the organiser after booking verification. For payment disputes or duplicate payment questions, contact support with your receipt details and registered mobile number.</li>
      </ul>
    </section>

    <section class="card">
      <h2>Reporting Bugs, Technical Issues &amp; Complaints</h2>
      <p>Inside the app, open <strong>Profile → Contact Support</strong> to send a private ticket to JainVerse Admin. When emailing about a technical issue, include your device model, OS version, app version, and a short description of what happened.</p>
    </section>

    <section class="card">
      <h2>Account Deletion &amp; Privacy Requests</h2>
      <p>You can permanently delete your account directly inside the app under <strong>Profile → Delete Account</strong>. For privacy questions, data correction requests, or deletion help if you cannot access the app, email us or review the pages below:</p>
      <div class="links">
        <a class="btn" href="${escapeHtml(privacyUrl)}">Privacy Policy</a>
        <a class="btn" href="${escapeHtml(deletionUrl)}">Account &amp; Data Deletion</a>
      </div>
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
