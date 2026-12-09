import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  MapPin,
  MessagesSquare,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  formatNotificationTimestamp,
  type NotificationIconKind,
  type NotificationPresentation,
  type NotificationRow,
} from "@/src/features/notifications/notificationHelpers";
import { homeTheme } from "@/src/theme";

type Props = {
  item: NotificationRow;
  presentation: NotificationPresentation;
  yatraName: string | null;
  onPress: () => void;
  onMarkRead: () => void;
};

function CategoryIcon({ kind, unread }: { kind: NotificationIconKind; unread: boolean }) {
  const defaultColor = unread ? homeTheme.colors.PRIMARY_PURPLE : homeTheme.colors.SECONDARY_TEXT;
  switch (kind) {
    case "new_yatra":
      return <MapPin size={16} strokeWidth={2} color={defaultColor} />;
    case "approved":
    case "confirmed":
      return (
        <CheckCircle2
          size={16}
          strokeWidth={2}
          color={unread ? homeTheme.colors.SUCCESS : homeTheme.colors.SECONDARY_TEXT}
        />
      );
    case "declined":
    case "payment_failed":
      return <AlertCircle size={16} strokeWidth={2} color="#B42318" />;
    case "waitlist":
    case "yatra_update":
      return <MessagesSquare size={16} strokeWidth={2} color={defaultColor} />;
    default:
      return <Bell size={16} strokeWidth={2} color={defaultColor} />;
  }
}

/**
 * Clean notification card styled in JainVerse's homeTheme.
 */
export function NotificationCard({
  item,
  presentation,
  yatraName,
  onPress,
  onMarkRead,
}: Props) {
  const unread = item.read_at === null;
  const isNegative =
    presentation.iconKind === "declined" || presentation.iconKind === "payment_failed";
  const isPositive =
    presentation.iconKind === "approved" || presentation.iconKind === "confirmed";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        unread ? styles.cardUnread : styles.cardRead,
        pressed && { opacity: 0.93 },
      ]}
    >
      <View
        style={[
          styles.iconBox,
          unread && styles.iconBoxUnread,
          isNegative && styles.iconBoxDanger,
          isPositive && unread && styles.iconBoxSuccess,
        ]}
      >
        <CategoryIcon kind={presentation.iconKind} unread={unread} />
      </View>

      <View style={styles.contentCol}>
        <View style={styles.topRow}>
          <View style={[styles.badgePill, unread && styles.badgePillUnread]}>
            <Text style={[styles.badgeText, unread && styles.badgeTextUnread]}>
              {presentation.badgeLabel}
            </Text>
          </View>

          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatNotificationTimestamp(item.created_at)}</Text>
            {unread ? <View style={styles.unreadDot} /> : null}
          </View>
        </View>

        <Text style={[styles.title, unread && styles.titleUnread]}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>

        {yatraName ? (
          <View style={styles.yatraTag}>
            <Text style={styles.yatraTagText} numberOfLines={1}>
              {yatraName}
            </Text>
          </View>
        ) : null}

        <View style={styles.footerRow}>
          {presentation.actionLabel ? (
            <View style={styles.actionRow}>
              <Text style={styles.actionText}>{presentation.actionLabel}</Text>
              <ChevronRight size={13} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
            </View>
          ) : (
            <View />
          )}

          {unread ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onMarkRead();
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.markReadBtn, pressed && { opacity: 0.75 }]}
            >
              <Check size={12} strokeWidth={2.4} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.markReadText}>Mark read</Text>
            </Pressable>
          ) : (
            <Text style={styles.readText}>Read</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
  },
  cardUnread: {
    backgroundColor: homeTheme.colors.WHITE,
    borderColor: "rgba(104, 69, 184, 0.28)",
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardRead: {
    backgroundColor: homeTheme.colors.WHITE,
    borderColor: homeTheme.colors.BORDER,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  iconBoxUnread: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  iconBoxSuccess: {
    backgroundColor: "#ECFDF3",
  },
  iconBoxDanger: {
    backgroundColor: "#FEF3F2",
  },
  contentCol: {
    flex: 1,
    gap: 5,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  badgePillUnread: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  badgeText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  badgeTextUnread: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  timeText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  title: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  titleUnread: {
    color: homeTheme.colors.DEEP_PURPLE,
  },
  body: {
    fontSize: 12,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraTag: {
    alignSelf: "flex-start",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  yatraTagText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  actionText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  markReadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  markReadText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  readText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
