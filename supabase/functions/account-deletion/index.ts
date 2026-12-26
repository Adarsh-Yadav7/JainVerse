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

  let supportEmail = "jainverse1113@gmail.com";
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
    // Serve fallback contact details if DB query is temporarily unavailable.
  }

  const contactItems = [
    supportEmail
      ? `<li><strong>Email:</strong> <a href="mailto:${escapeHtml(supportEmail)}?subject=JainVerse%20Account%20Deletion%20Request">${escapeHtml(supportEmail)}</a></li>`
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
  <title>JainVerse Account &amp; Data Deletion</title>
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
      font-size: 25px;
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
    p, ol, ul {
      margin: 0;
      font-size: 14.5px;
      color: var(--text);
    }
    ol, ul {
      padding-left: 20px;
    }
    li + li {
      margin-top: 6px;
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
      <h1>Request Account &amp; Data Deletion</h1>
      <p class="meta">How to delete your JainVerse account and associated personal data</p>
    </header>

    <section class="card">
      <h2>1. How to Request Account Deletion</h2>
      <ol>
        <li><strong>Directly in the JainVerse app:</strong> Sign in, open <strong>Profile</strong>, tap <strong>Delete Account</strong> at the bottom of your profile screen, and confirm permanent deletion.</li>
        <li><strong>Via in-app support or email (if you cannot access your profile):</strong> Open <strong>Profile → Contact Support</strong> or send a deletion request from your registered email / mobile number to the support contact below.</li>
      </ol>
    </section>

    <section class="card">
      <h2>2. Support Contact</h2>
      <p>Send account deletion requests to our team:</p>
      <ul style="margin-top: 8px;">
        ${contactItems}
      </ul>
    </section>

    <section class="card">
      <h2>3. What Data Is Deleted vs. Retained</h2>
      <ul>
        <li><strong>Deleted:</strong> Your profile details (name, phone number, email, date of birth, home city, occupation, profile photo), push notification tokens, and optional marketing preferences are permanently removed or anonymised upon completion of your request.</li>
        <li><strong>Automatic 72-hour Yatra cleanup:</strong> Temporary payment proof screenshots and Yatra group chat threads/messages/attachments are automatically and permanently deleted 72 hours after a Yatra is completed.</li>
        <li><strong>Retained where required by law:</strong> Financial/receipt records, booking history, grievance/moderation records, audit logs, and legal consent acceptance records may be retained as required for legal compliance, accounting, and dispute resolution.</li>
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
