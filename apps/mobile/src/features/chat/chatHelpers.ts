import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/src/lib/supabase";

export type ChatFilterKey = "all" | "groups" | "organisers";

export type PublicTravellerProfile = {
  user_id: string;
  full_name: string | null;
  photo_path: string | null;
  home_city: string | null;
  occupation_category: string | null;
  occupation_detail: string | null;
};

export type GroupMemberDisplay = {
  userId: string;
  memberRole: "admin" | "member";
  displayName: string;
  photoPath: string | null;
  subtitle: string | null;
};

export type ChatThreadSummary = {
  threadId: string;
  yatraId: string;
  yatraName: string;
  coverPath: string | null;
  organiserId: string | null;
  organiserName: string;
  organiserLogoPath: string | null;
  organiserVerified: boolean;
  routeLabel: string;
  departureDate: string;
  memberRole: "admin" | "member";
  participantCount: number;
  latestMessageBody: string | null;
  latestMessageAt: string | null;
  latestSenderName: string | null;
  latestSenderIsMe: boolean;
  hasOrganiserActivity: boolean;
  unreadCount: number;
  threadCreatedAt: string;
};

function lastReadStorageKey(userId: string): string {
  return `jainverse_chat_last_read_${userId}`;
}

export async function getLastReadMap(userId: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(lastReadStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export async function markThreadRead(
  userId: string,
  threadId: string,
  isoTimestamp = new Date().toISOString(),
): Promise<void> {
  try {
    const map = await getLastReadMap(userId);
    const prev = map[threadId];
    if (prev && prev >= isoTimestamp) return;
    map[threadId] = isoTimestamp;
    await AsyncStorage.setItem(lastReadStorageKey(userId), JSON.stringify(map));
  } catch {
    // Non-fatal persistence error; in-memory state still works.
  }
}

export function computeUnreadCount(
  messages: { sender_id: string; created_at: string }[],
  myUserId: string,
  lastReadAt: string | undefined,
): number {
  let count = 0;
  for (const msg of messages) {
    if (msg.sender_id === myUserId) continue;
    if (!lastReadAt || msg.created_at > lastReadAt) {
      count++;
    }
  }
  return count;
}

export function filterAndSortThreads(
  threads: ChatThreadSummary[],
  opts: { query: string; filter: ChatFilterKey },
): ChatThreadSummary[] {
  const q = opts.query.trim().toLowerCase();

  return threads
    .filter((t) => {
      if (opts.filter === "groups") {
        // Yatra group threads have an associated yatraId
        if (!t.yatraId) return false;
      } else if (opts.filter === "organisers") {
        // Threads with active organiser announcements/messages
        if (!t.hasOrganiserActivity) return false;
      }

      if (!q) return true;
      const haystack = [
        t.yatraName,
        t.organiserName,
        t.routeLabel,
        t.latestMessageBody ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      const aTime = a.latestMessageAt ?? a.threadCreatedAt;
      const bTime = b.latestMessageAt ?? b.threadCreatedAt;
      return bTime.localeCompare(aTime);
    });
}

export function formatChatTime(iso: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const now = new Date();
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  if (sameDay) {
    return dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JY";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Resolves public-only display details for authorised chat members.
 * Never queries or exposes private phone numbers, emails, DOBs, or emergency contacts.
 */
export async function fetchPublicParticipantsMap(
  members: { user_id: string; member_role: string }[],
  organiserInfo: {
    profile_id?: string | null;
    organiser_name: string;
    logo_path: string | null;
  } | null,
): Promise<Map<string, GroupMemberDisplay>> {
  const result = new Map<string, GroupMemberDisplay>();
  const uniqueMembers = Array.from(new Map(members.map((m) => [m.user_id, m])).values());

  await Promise.all(
    uniqueMembers.map(async (m) => {
      if (m.member_role === "admin" || (organiserInfo?.profile_id && m.user_id === organiserInfo.profile_id)) {
        result.set(m.user_id, {
          userId: m.user_id,
          memberRole: "admin",
          displayName: organiserInfo?.organiser_name || "Yatra Organiser",
          photoPath: organiserInfo?.logo_path ?? null,
          subtitle: "Yatra Organiser",
        });
        return;
      }

      const { data, error } = await supabase.rpc("get_public_traveller_profile", {
        p_user_id: m.user_id,
      });

      if (!error && data) {
        const pub = data as PublicTravellerProfile;
        const occupation = [pub.occupation_category?.replace(/_/g, " "), pub.occupation_detail]
          .filter(Boolean)
          .join(" · ");
        const sub = [pub.home_city, occupation].filter(Boolean).join(" · ") || null;
        result.set(m.user_id, {
          userId: m.user_id,
          memberRole: "member",
          displayName: pub.full_name?.trim() || "Fellow Traveller",
          photoPath: pub.photo_path ?? null,
          subtitle: sub,
        });
      } else {
        result.set(m.user_id, {
          userId: m.user_id,
          memberRole: "member",
          displayName: "Fellow Traveller",
          photoPath: null,
          subtitle: null,
        });
      }
    }),
  );

  return result;
}
