export const APP_ROLES = ["traveller", "organiser", "admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const OCCUPATION_CATEGORIES = [
  {
    key: "student",
    label: "Student",
    requiresDetail: true,
    prompt: "What are you studying? Include course/field; institution is optional.",
  },
  {
    key: "business_owner",
    label: "Business owner",
    requiresDetail: true,
    prompt: "What business or industry are you in?",
  },
  {
    key: "employed",
    label: "Job / Employed",
    requiresDetail: true,
    prompt: "What is your role and industry?",
  },
  {
    key: "freelancer",
    label: "Freelancer",
    requiresDetail: true,
    prompt: "What services or skills do you offer?",
  },
  {
    key: "content_creator",
    label: "Influencer / Content creator",
    requiresDetail: true,
    prompt: "What type of content do you create?",
  },
  {
    key: "homemaker",
    label: "Homemaker",
    requiresDetail: false,
    prompt: "Short description (optional)",
  },
  {
    key: "professional",
    label: "Professional / Self-employed",
    requiresDetail: true,
    prompt: "What is your profession or area of practice?",
  },
  {
    key: "other",
    label: "Other",
    requiresDetail: true,
    prompt: "Tell us a little about what you do.",
  },
  {
    key: "prefer_not_to_say",
    label: "Prefer not to say",
    requiresDetail: false,
    prompt: "",
  },
] as const;

export type OccupationCategory = (typeof OCCUPATION_CATEGORIES)[number]["key"];

export function occupationLabel(key: string | null | undefined): string {
  if (!key) return "";
  return OCCUPATION_CATEGORIES.find((item) => item.key === key)?.label ?? key;
}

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

export * from "./dates.ts";
export * from "./legal.ts";
export * from "./locations.ts";
export * from "./retention.ts";
