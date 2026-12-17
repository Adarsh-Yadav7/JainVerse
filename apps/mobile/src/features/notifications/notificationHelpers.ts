export type NotificationDbCategory = "discovery" | "booking" | "travel" | "general";

export type NotificationFilterKey =
  | "all"
  | "unread"
  | "yatra_updates"
  | "booking_payments"
  | "general";

export type NotificationPayload = {
  event?: string;
  yatra_id?: string;
  yatra_name?: string;
  destination_name?: string;
  starting_city_name?: string;
  departure_date?: string;
  package_price?: number | string;
  interest_id?: string;
  receipt_number?: string;
  payment_id?: string;
  booking_id?: string;
  thread_id?: string;
  route?: string;
};

export type NotificationRow = {
  id: string;
  user_id?: string;
  category: NotificationDbCategory;
  title: string;
  body: string;
  data: NotificationPayload | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationIconKind =
  | "new_yatra"
  | "approved"
  | "declined"
  | "confirmed"
  | "waitlist"
  | "payment_failed"
  | "yatra_update"
  | "general";

export type NotificationTargetRoute =
  | { pathname: "/user/yatra/[id]"; params: { id: string } }
  | { pathname: "/user/booking-review/[interestId]"; params: { interestId: string } }
  | { pathname: "/user/pay/[interestId]"; params: { interestId: string } }
  | { pathname: "/chat/[threadId]"; params: { threadId: string } }
  | { pathname: "/user/profile" }
  | { pathname: "/user/edit-profile" }
  | null;

export type NotificationPresentation = {
  iconKind: NotificationIconKind;
  badgeLabel: string;
  yatraName: string | null;
  actionLabel: string | null;
  target: NotificationTargetRoute;
};

export const NOTIFICATION_PAGE_SIZE = 20;

export const NOTIFICATION_FILTERS: {
  key: NotificationFilterKey;
  label: string;
}[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "yatra_updates", label: "Yatra Updates" },
  { key: "booking_payments", label: "Booking & Payments" },
  { key: "general", label: "General" },
];

export function matchesNotificationFilter(
  row: Pick<NotificationRow, "category" | "read_at">,
  filter: NotificationFilterKey,
): boolean {
  switch (filter) {
    case "unread":
      return row.read_at === null;
    case "yatra_updates":
      return row.category === "discovery" || row.category === "travel";
    case "booking_payments":
      return row.category === "booking";
    case "general":
      return row.category === "general";
    default:
      return true;
  }
}

export function resolveNotificationTarget(row: NotificationRow): NotificationTargetRoute {
  const data = row.data ?? {};
  const titleLower = row.title.toLowerCase();

  if (data.route === "/user/edit-profile" || data.event === "profile_reminder") {
    return { pathname: "/user/edit-profile" };
  }
  if (data.route === "/user/profile" || data.event === "account_updated") {
    return { pathname: "/user/profile" };
  }

  // Approved request / waitlist invite / failed payment -> review before payment
  if (
    data.interest_id &&
    (data.event === "payment_failed" ||
      titleLower.includes("approved") ||
      titleLower.includes("seat opened"))
  ) {
    return {
      pathname: "/user/booking-review/[interestId]",
      params: { interestId: String(data.interest_id) },
    };
  }

  // Payment confirmed / refund update / booking receipt -> booking & receipts in Profile
  if (
    data.receipt_number ||
    data.payment_id ||
    data.booking_id ||
    titleLower.includes("booking confirmed") ||
    titleLower.includes("refund")
  ) {
    return { pathname: "/user/profile" };
  }

  // Group chat announcement / group add -> thread if available
  if (data.thread_id) {
    return {
      pathname: "/chat/[threadId]",
      params: { threadId: String(data.thread_id) },
    };
  }

  // Any Yatra-specific update, new Yatra, cancellation, waitlist, or rejection -> Yatra detail
  if (data.yatra_id) {
    return {
      pathname: "/user/yatra/[id]",
      params: { id: String(data.yatra_id) },
    };
  }

  return null;
}

export function getNotificationPresentation(row: NotificationRow): NotificationPresentation {
  const data = row.data ?? {};
  const titleLower = row.title.toLowerCase();
  const yatraName = data.yatra_name?.trim() || null;
  const target = resolveNotificationTarget(row);

  if (row.category === "discovery" || data.event === "new_yatra") {
    return {
      iconKind: "new_yatra",
      badgeLabel: "New Yatra",
      yatraName,
      actionLabel: target ? "View Yatra →" : null,
      target,
    };
  }

  if (row.category === "booking") {
    if (titleLower.includes("approved") || titleLower.includes("seat opened")) {
      return {
        iconKind: "approved",
        badgeLabel: "Interest Approved",
        yatraName,
        actionLabel: data.interest_id ? "Proceed to Payment →" : null,
        target,
      };
    }
    if (titleLower.includes("declined") || titleLower.includes("rejected")) {
      return {
        iconKind: "declined",
        badgeLabel: "Request Update",
        yatraName,
        actionLabel: target ? "View Yatra →" : null,
        target,
      };
    }
    if (data.event === "payment_failed" || titleLower.includes("failed")) {
      return {
        iconKind: "payment_failed",
        badgeLabel: "Payment Failed",
        yatraName,
        actionLabel: data.interest_id ? "Retry Payment →" : null,
        target,
      };
    }
    if (titleLower.includes("full") || titleLower.includes("waitlist")) {
      return {
        iconKind: "waitlist",
        badgeLabel: "Waitlisted",
        yatraName,
        actionLabel: target ? "View Yatra →" : null,
        target,
      };
    }
    if (
      titleLower.includes("confirmed") ||
      titleLower.includes("refund") ||
      data.receipt_number
    ) {
      return {
        iconKind: "confirmed",
        badgeLabel: titleLower.includes("refund") ? "Refund Update" : "Booking Confirmed",
        yatraName,
        actionLabel: target ? "View Receipt →" : null,
        target,
      };
    }
    return {
      iconKind: "confirmed",
      badgeLabel: "Booking",
      yatraName,
      actionLabel: target ? "View Details →" : null,
      target,
    };
  }

  if (row.category === "travel") {
    return {
      iconKind: "yatra_update",
      badgeLabel: titleLower.includes("cancel")
        ? "Yatra Cancelled"
        : data.event === "organiser_announcement"
          ? "Organiser Announcement"
          : "Yatra Update",
      yatraName,
      actionLabel: data.thread_id
        ? "Open Group Chat →"
        : target
          ? "View Yatra →"
          : null,
      target,
    };
  }

  return {
    iconKind: "general",
    badgeLabel:
      data.event === "profile_reminder"
        ? "Profile Reminder"
        : data.event === "account_updated"
          ? "Account"
          : "General",
    yatraName,
    actionLabel:
      data.event === "profile_reminder"
        ? "Complete Profile →"
        : target
          ? "Open Profile →"
          : null,
    target,
  };
}

export function formatNotificationTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const datePart = dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const timePart = dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  return `${datePart}, ${timePart}`;
}
