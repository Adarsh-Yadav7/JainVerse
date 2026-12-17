const DD_MM_YYYY_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const ISO_YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatDigitsWithoutTrailingHyphen(digits: string): string {
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

/**
 * Formats user-entered digits into DD-MM-YYYY while typing.
 * - Typing/pasting "25122026" produces "25-12-2026".
 * - Immediately appends "-" after DD and MM while typing forward.
 * - Deleting backward never gets stuck on a hyphen ("25-" + backspace -> "2", "25-1" + backspace -> "25").
 */
export function formatDateDigitsInput(nextText: string, prevFormatted = ""): string {
  const nextDigits = nextText.replace(/\D/g, "").slice(0, 8);
  const prevDigits = prevFormatted.replace(/\D/g, "");
  const isDeleting = nextText.length < prevFormatted.length;

  if (isDeleting) {
    // If user pressed backspace on a trailing hyphen ("25-" -> "25"), drop the preceding digit too.
    if (prevFormatted.endsWith("-") && nextDigits.length === prevDigits.length) {
      return formatDigitsWithoutTrailingHyphen(nextDigits.slice(0, -1));
    }
    return formatDigitsWithoutTrailingHyphen(nextDigits);
  }

  if (nextDigits.length < 2) return nextDigits;
  if (nextDigits.length === 2) return `${nextDigits}-`;
  if (nextDigits.length === 3) return `${nextDigits.slice(0, 2)}-${nextDigits.slice(2)}`;
  if (nextDigits.length === 4) return `${nextDigits.slice(0, 2)}-${nextDigits.slice(2)}-`;
  return `${nextDigits.slice(0, 2)}-${nextDigits.slice(2, 4)}-${nextDigits.slice(4)}`;
}

/**
 * Converts a DD-MM-YYYY string to ISO YYYY-MM-DD if it represents a real calendar date.
 * Rejects impossible dates such as 31-02-2026 or 29-02-2025.
 */
export function ddmmyyyyToIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = DD_MM_YYYY_RE.exec(trimmed);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export function isValidDdmmyyyyDate(value: string | null | undefined): boolean {
  return ddmmyyyyToIso(value) !== null;
}

/**
 * Formats a valid DD-MM-YYYY string into a readable label such as "25 Dec 2026".
 */
export function formatReadableDdmmyyyy(value: string | null | undefined): string | null {
  const iso = ddmmyyyyToIso(value);
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Converts a database ISO YYYY-MM-DD date string to DD-MM-YYYY for display/editing.
 */
export function isoToDdmmyyyy(iso: string | null | undefined): string {
  if (!iso) return "";
  const slice = iso.trim().slice(0, 10);
  const match = ISO_YYYY_MM_DD_RE.exec(slice);
  if (!match) return "";
  const [, yyyy, mm, dd] = match;
  const formatted = `${dd}-${mm}-${yyyy}`;
  return isValidDdmmyyyyDate(formatted) ? formatted : "";
}

/**
 * Returns today's local calendar date formatted as YYYY-MM-DD.
 */
export function localTodayIso(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns today's calendar date in Asia/Kolkata (IST) formatted as YYYY-MM-DD,
 * matching backend `(now() at time zone 'Asia/Kolkata')::date` checks.
 */
export function istTodayIso(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Computes the effective calendar-aware status for a Yatra so UI immediately
 * reflects automatic Published -> Ongoing -> Completed transitions at IST midnight.
 */
export function computeEffectiveYatraStatus(
  status: string | null | undefined,
  departureDateIso: string | null | undefined,
  returnDateIso: string | null | undefined,
  todayIst = istTodayIso(),
): string {
  const raw = (status ?? "draft").trim();
  const dep = departureDateIso?.slice(0, 10) ?? "";
  const ret = returnDateIso?.slice(0, 10) ?? "";
  if (!dep || !ret) return raw;

  if (raw === "published" || raw === "registration_closed" || raw === "ongoing") {
    if (ret < todayIst) return "completed";
    if (dep <= todayIst && ret >= todayIst) return "ongoing";
  }
  return raw;
}

/**
 * Organisers may edit a Yatra and its itinerary only before its start date
 * (or while still in draft/pending_review). Once started (ongoing) or completed, editing is locked.
 */
export function canOrganiserEditYatra(
  status: string | null | undefined,
  departureDateIso: string | null | undefined,
  returnDateIso?: string | null | undefined,
  todayIst = istTodayIso(),
): boolean {
  const effective = computeEffectiveYatraStatus(status, departureDateIso, returnDateIso, todayIst);
  if (effective === "draft" || effective === "pending_review") return true;
  if (effective === "published" || effective === "registration_closed") {
    const dep = departureDateIso?.slice(0, 10) ?? "";
    return Boolean(dep && dep > todayIst);
  }
  return false;
}

/**
 * Organisers manage interested users only before the Yatra begins (not in ongoing/completed/cancelled).
 */
export function canOrganiserManageInterests(
  status: string | null | undefined,
  departureDateIso: string | null | undefined,
  returnDateIso?: string | null | undefined,
  todayIst = istTodayIso(),
): boolean {
  const effective = computeEffectiveYatraStatus(status, departureDateIso, returnDateIso, todayIst);
  if (effective === "ongoing" || effective === "completed" || effective === "cancelled") {
    return false;
  }
  const dep = departureDateIso?.slice(0, 10) ?? "";
  if ((effective === "published" || effective === "registration_closed") && dep && dep <= todayIst) {
    return false;
  }
  return true;
}

/**
 * Validates Yatra departure & return dates in DD-MM-YYYY format and returns ISO equivalents on success.
 * When minDepartureIso is provided, rejects departure dates earlier than minDepartureIso.
 */
export function validateYatraDateRange(
  departureDisplay: string,
  returnDisplay: string,
  options?: { minDepartureIso?: string },
): { ok: true; departureIso: string; returnIso: string } | { ok: false; error: string } {
  const depIso = ddmmyyyyToIso(departureDisplay);
  if (!depIso) {
    return { ok: false, error: "Enter a valid departure date in DD-MM-YYYY format." };
  }
  if (options?.minDepartureIso && depIso < options.minDepartureIso) {
    return { ok: false, error: "Departure date cannot be earlier than today's date." };
  }
  const retIso = ddmmyyyyToIso(returnDisplay);
  if (!retIso) {
    return { ok: false, error: "Enter a valid return date in DD-MM-YYYY format." };
  }
  if (retIso < depIso) {
    return { ok: false, error: "Return date cannot be earlier than departure date." };
  }
  return { ok: true, departureIso: depIso, returnIso: retIso };
}
