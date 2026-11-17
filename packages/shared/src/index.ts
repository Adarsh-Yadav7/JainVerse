export const APP_ROLES = ["user", "organiser", "admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const INTEREST_STATUSES = [
  "submitted",
  "approved",
  "rejected",
  "confirmed",
  "waitlisted",
  "sold_out",
  "cancelled",
] as const;
export type InterestStatus = (typeof INTEREST_STATUSES)[number];

export const PAYMENT_PROVIDERS = ["qr", "razorpay"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const APPROVAL_COPY =
  "Your request is approved. Your seat is confirmed only after successful payment and if a seat is still available.";

export function ageYears(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const born = new Date(`${dob.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(born.getTime())) return null;
  let age = today.getFullYear() - born.getFullYear();
  const month = today.getMonth() - born.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < born.getDate())) age -= 1;
  return age;
}

export function toE164India(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.startsWith("91") && digits.length > 12) return `+${digits}`;
  return input.trim().startsWith("+") ? `+${digits}` : `+${digits}`;
}

export function phoneDigits(input: string): string {
  return toE164India(input).replace(/\D/g, "");
}
