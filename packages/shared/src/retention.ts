export const YATRA_RETENTION_HOURS = 72;
export const YATRA_RETENTION_MS = YATRA_RETENTION_HOURS * 60 * 60 * 1000;

export type RetentionNotificationStage =
  | "completed_notice"
  | "reminder_24h"
  | "reminder_3h"
  | "deleted_notice";

/**
 * Computes the exact 72-hour deletion deadline from a Yatra completion timestamp.
 */
export function computeDeletionDeadline(completedAtIso: string | Date): Date {
  const base = completedAtIso instanceof Date ? completedAtIso : new Date(completedAtIso);
  if (Number.isNaN(base.getTime())) {
    throw new Error("Invalid completion timestamp.");
  }
  return new Date(base.getTime() + YATRA_RETENTION_MS);
}

/**
 * Formats an ISO/Date timestamp into IST date ("15 December 2026") and time ("6:00 PM").
 */
export function formatIstSchedule(timestamp: string | Date): {
  dateLabel: string;
  timeLabel: string;
  fullLabel: string;
} {
  const dt = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(dt.getTime())) {
    return { dateLabel: "—", timeLabel: "—", fullLabel: "—" };
  }

  const dateLabel = dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const timeLabel = dt
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    })
    .replace(/\s+/g, " ")
    .trim();

  return {
    dateLabel,
    timeLabel,
    fullLabel: `${dateLabel}, ${timeLabel} IST`,
  };
}

/**
 * Formats time remaining before scheduled deletion (e.g. "2 days, 5 hours").
 */
export function formatRemainingRetentionTime(
  deleteAfterIso: string | Date | null | undefined,
  now = new Date(),
): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  label: string;
} {
  if (!deleteAfterIso) {
    return { expired: true, days: 0, hours: 0, minutes: 0, label: "Not scheduled" };
  }
  const target = deleteAfterIso instanceof Date ? deleteAfterIso : new Date(deleteAfterIso);
  if (Number.isNaN(target.getTime())) {
    return { expired: true, days: 0, hours: 0, minutes: 0, label: "Invalid deadline" };
  }

  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, label: "Expired" };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return {
      expired: false,
      days,
      hours,
      minutes,
      label: `${days} ${days === 1 ? "day" : "days"}, ${hours} ${hours === 1 ? "hour" : "hours"}`,
    };
  }
  if (hours > 0) {
    return {
      expired: false,
      days,
      hours,
      minutes,
      label: `${hours} ${hours === 1 ? "hour" : "hours"}, ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
    };
  }
  return {
    expired: false,
    days,
    hours,
    minutes,
    label: `${Math.max(minutes, 1)} ${Math.max(minutes, 1) === 1 ? "minute" : "minutes"}`,
  };
}

/**
 * Checks whether temporary Yatra data export is still permitted for a completed Yatra.
 */
export function canExportYatraData(params: {
  status: string;
  completedAt?: string | null;
  dataDeletionAt?: string | null;
  tempDataDeletedAt?: string | null;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const { status, completedAt, dataDeletionAt, tempDataDeletedAt, now = new Date() } = params;
  if (status !== "completed") {
    return { allowed: false, reason: "Export becomes available once the Yatra is marked completed." };
  }
  if (tempDataDeletedAt) {
    return {
      allowed: false,
      reason: "Temporary payment screenshots and group chat data were permanently deleted after the 72-hour retention window.",
    };
  }
  const deadline =
    dataDeletionAt ?? (completedAt ? computeDeletionDeadline(completedAt).toISOString() : null);
  if (!deadline) {
    return { allowed: false, reason: "Deletion schedule is unavailable for this Yatra." };
  }
  if (new Date(deadline).getTime() <= now.getTime()) {
    return {
      allowed: false,
      reason: "The 72-hour export window has expired and temporary data is queued for permanent deletion.",
    };
  }
  return { allowed: true };
}

/**
 * Builds canonical retention notification copy matching Phase 1 requirements.
 */
export function buildRetentionNotificationCopy(
  stage: RetentionNotificationStage,
  yatraName: string,
  deleteAfterIso?: string | null,
): { title: string; body: string } {
  const schedule = deleteAfterIso ? formatIstSchedule(deleteAfterIso) : null;
  switch (stage) {
    case "completed_notice":
      return {
        title: `Export Yatra data · ${yatraName}`,
        body: `Your Yatra ${yatraName} has been completed. Its payment screenshots and group chat data will be permanently deleted on ${schedule?.dateLabel ?? "the scheduled date"} at ${schedule?.timeLabel ?? "the scheduled time"}. Export your Yatra data before then if you wish to keep a copy.`,
      };
    case "reminder_24h":
      return {
        title: `24h reminder · ${yatraName}`,
        body: `Reminder: Data related to ${yatraName} will be permanently deleted tomorrow at ${schedule?.timeLabel ?? "the scheduled time"}. Export your Yatra data before the deadline if required.`,
      };
    case "reminder_3h":
      return {
        title: `Final reminder · ${yatraName}`,
        body: `Final reminder: Payment screenshots and group chat data related to ${yatraName} will be permanently deleted in 3 hours. Export your data now if you wish to retain a copy.`,
      };
    case "deleted_notice":
      return {
        title: `Temporary data deleted · ${yatraName}`,
        body: `Temporary data related to ${yatraName} has been permanently deleted as scheduled.`,
      };
  }
}

