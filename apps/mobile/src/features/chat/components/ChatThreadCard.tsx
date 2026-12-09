import { Image } from "expo-image";
import { BadgeCheck, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  formatChatTime,
  initialsForName,
  type ChatThreadSummary,
} from "@/src/features/chat/chatHelpers";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

type Props = {
  item: ChatThreadSummary;
  onPress: () => void;
};

/**
 * Conversation card for the Traveller Chats list, styled in JainVerse's homeTheme.
 */
export function ChatThreadCard({ item, onPress }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarUri = mediaUrl(item.coverPath || item.organiserLogoPath);
  const showImage = Boolean(avatarUri && !imgFailed);

  let preview = "No messages yet. Tap to open group chat.";
  if (item.latestMessageBody) {
    const prefix = item.latestSenderIsMe
      ? "You: "
      : item.latestSenderName
        ? `${item.latestSenderName}: `
        : "";
    preview = `${prefix}${item.latestMessageBody}`;
  }

  const hasUnread = item.unreadCount > 0;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open group chat ${item.yatraName}`}
    >
      {showImage ? (
        <Image
          source={{ uri: avatarUri! }}
          style={styles.avatar}
          contentFit="cover"
          cachePolicy="memory-disk"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={styles.avatarFallback}>
          <Text style={styles.avatarInitials}>{initialsForName(item.yatraName)}</Text>
        </View>
      )}

      <View style={styles.center}>
        <View style={styles.topRow}>
          <Text style={styles.title} numberOfLines={1}>
            {item.yatraName}
          </Text>
          <Text style={[styles.timeText, hasUnread && styles.timeTextUnread]}>
            {formatChatTime(item.latestMessageAt ?? item.threadCreatedAt)}
          </Text>
        </View>

        <View style={styles.orgRow}>
          <Text style={styles.orgName} numberOfLines={1}>
            {item.organiserName}
          </Text>
          {item.organiserVerified ? (
            <BadgeCheck size={12.5} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
          ) : null}
          {item.routeLabel ? (
            <Text style={styles.routeText} numberOfLines={1}>
              · {item.routeLabel}
            </Text>
          ) : null}
        </View>

        <View style={styles.bottomRow}>
          <Text style={[styles.previewText, hasUnread && styles.previewTextUnread]} numberOfLines={1}>
            {preview}
          </Text>
          {hasUnread ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {item.unreadCount > 99 ? "99+" : item.unreadCount}
              </Text>
            </View>
          ) : (
            <ChevronRight size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.93,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 15,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  center: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  timeText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  timeTextUnread: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  orgRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  orgName: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.DEEP_PURPLE,
    flexShrink: 1,
  },
  routeText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flexShrink: 1,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 1,
  },
  previewText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  previewTextUnread: {
    color: homeTheme.colors.PRIMARY_TEXT,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: {
    color: homeTheme.colors.WHITE,
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
  },
});
