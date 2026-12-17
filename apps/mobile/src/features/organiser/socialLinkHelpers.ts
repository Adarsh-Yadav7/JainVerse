/** Extracts a compact `@handle` from an Instagram profile URL or handle input. */
export function formatInstagramDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const withoutQuery = trimmed.split(/[?#]/)[0]?.trim() ?? "";
  if (withoutQuery.startsWith("@")) {
    return `@${withoutQuery.slice(1).replace(/\/+$/, "")}`;
  }

  try {
    const withScheme = /^https?:\/\//i.test(withoutQuery)
      ? withoutQuery
      : `https://${withoutQuery}`;
    const url = new URL(withScheme);
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length > 0 && url.hostname.toLowerCase().includes("instagram")) {
      const handle = segments[0].replace(/^@/, "");
      return handle ? `@${handle}` : trimmed;
    }
  } catch {
    // Fall back to string parsing below
  }

  const cleaned = withoutQuery
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split("/")[0]
    ?.trim();
  return cleaned ? `@${cleaned}` : trimmed;
}

/** Formats a website URL into a clean host/path label without scheme, `www.`, or trailing slash. */
export function formatWebsiteDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withScheme);
    const host = url.hostname.replace(/^www\./i, "");
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");
    return `${host}${path}` || trimmed;
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .replace(/\/+$/, "");
  }
}

/** Normalizes an external link with `https://` when omitted so Linking.openURL can open it safely. */
export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("@")) {
    return `https://www.instagram.com/${trimmed.slice(1)}/`;
  }
  return `https://${trimmed}`;
}

