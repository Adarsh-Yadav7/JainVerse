import { Image } from "expo-image";
import { BadgeCheck, Megaphone, Pin } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { formatChatTime, initialsForName } from "@/src/features/chat/chatHelpers";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

export type ChatMessageItem = {
  id: string;
  body: string;
  sender_id: string;
  is_pinned: boolean;
  is_announcement: boolean;
  created_at: string;
  attachment_path: string | null;
};

type Props = {
  item: ChatMessageItem;
  isMine: boolean;
  senderName: string;
  senderPhotoPath?: string | null;
  senderIsAdmin: boolean;
  showSenderHeader: boolean;
  isGroupedWithPrev: boolean;
  signedUri: string | null;
  canPin: boolean;
  onPressImage: (uri: string) => void;
  onTogglePin: (item: ChatMessageItem) => void;
};

/**
 * Individual message bubble for Yatra group chats styled in JainVerse's homeTheme.
 * Groups consecutive messages from the same sender and omits redundant "You" labels.
 */
export function ChatMessageBubble({
  item,
  isMine,
  senderName,
  senderPhotoPath,
  senderIsAdmin,
  showSenderHeader,
  isGroupedWithPrev,
  signedUri,
  canPin,
  onPressImage,
  onTogglePin,
}: Props) {
  const avatarUri = !isMine && showSenderHeader ? mediaUrl(senderPhotoPath) : null;
  const hasBadges = item.is_announcement || item.is_pinned;
  const shouldRenderMetaRow =
    (!isMine && showSenderHeader) || hasBadges;

  return (
    <View
      style={[
        styles.row,
        isMine ? styles.rowMine : styles.rowOther,
        isGroupedWithPrev ? styles.spacingGrouped : styles.spacingDefault,
      ]}
    >
      {/* Left avatar slot on incoming messages so consecutive bubbles align cleanly */}
      {!isMine ? (
        <View style={styles.avatarSlot}>
          {showSenderHeader ? (
            avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatarFallback, senderIsAdmin && styles.avatarFallbackOrg]}>
                <Text style={styles.avatarInitials}>{initialsForName(senderName)}</Text>
              </View>
            )
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleOther,
          item.is_announcement && !isMine && styles.bubbleAnnouncement,
        ]}
      >
        {shouldRenderMetaRow ? (
          <View style={styles.senderMetaRow}>
            {!isMine && showSenderHeader ? (
              <View style={styles.senderIdentity}>
                <Text
                  style={[styles.senderName, senderIsAdmin && styles.senderNameOrg]}
                  numberOfLines={1}
                >
                  {senderName}
                </Text>
                {senderIsAdmin ? (
                  <BadgeCheck
                    size={12}
                    strokeWidth={2.2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                ) : null}
              </View>
            ) : null}

            {item.is_announcement ? (
              <View style={[styles.badgePill, isMine && styles.badgePillMine]}>
                <Megaphone
                  size={10}
                  strokeWidth={2.2}
                  color={isMine ? homeTheme.colors.WHITE : homeTheme.colors.PRIMARY_PURPLE}
                />
                <Text style={[styles.badgeText, isMine && styles.badgeTextMine]}>Announcement</Text>
              </View>
            ) : null}

            {item.is_pinned ? (
              <View style={[styles.badgePill, isMine && styles.badgePillMine]}>
                <Pin
                  size={10}
                  strokeWidth={2.2}
                  color={isMine ? homeTheme.colors.WHITE : homeTheme.colors.PRIMARY_PURPLE}
                />
                <Text style={[styles.badgeText, isMine && styles.badgeTextMine]}>Pinned</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {signedUri ? (
          <Pressable onPress={() => onPressImage(signedUri)}>
            <Image
              source={{ uri: signedUri }}
              style={styles.msgImage}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          </Pressable>
        ) : item.attachment_path ? (
          <View style={[styles.msgImagePlaceholder, isMine && styles.msgImagePlaceholderMine]}>
            <ActivityIndicator
              color={isMine ? homeTheme.colors.WHITE : homeTheme.colors.PRIMARY_PURPLE}
              size="small"
            />
            <Text style={[styles.msgSubNote, isMine && { color: homeTheme.colors.WHITE }]}>
              Loading image…
            </Text>
          </View>
        ) : null}

        {item.body ? (
          <Text style={[styles.msgBody, isMine && styles.msgBodyMine]}>{item.body}</Text>
        ) : null}

        <View style={styles.footerRow}>
          {canPin ? (
            <Pressable onPress={() => onTogglePin(item)} hitSlop={8}>
              <Text style={[styles.actionLink, isMine && styles.actionLinkMine]}>
                {item.is_pinned ? "Unpin" : "Pin"}
              </Text>
            </Pressable>
          ) : (
            <View />
          )}

          <Text style={[styles.msgTime, isMine && styles.msgTimeMine]}>
            {formatChatTime(item.created_at)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  rowMine: {
    justifyContent: "flex-end",
  },
  rowOther: {
    justifyContent: "flex-start",
    gap: 8,
  },
  spacingDefault: {
    marginTop: 10,
  },
  spacingGrouped: {
    marginTop: 3,
  },
  avatarSlot: {
    width: 28,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  avatarFallback: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackOrg: {
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.28)",
  },
  avatarInitials: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 4,
  },
  bubbleMine: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderBottomRightRadius: 5,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  bubbleOther: {
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderBottomLeftRadius: 5,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  bubbleAnnouncement: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.28)",
  },
  senderMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 1,
  },
  senderIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  senderName: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  senderNameOrg: {
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  badgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgePillMine: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  badgeText: {
    fontSize: 10,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  badgeTextMine: {
    color: homeTheme.colors.WHITE,
  },
  msgImage: {
    width: 214,
    height: 164,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  msgImagePlaceholder: {
    width: 214,
    height: 110,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  msgImagePlaceholderMine: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  msgSubNote: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  msgBody: {
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  msgBodyMine: {
    color: homeTheme.colors.WHITE,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 1,
  },
  msgTime: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  msgTimeMine: {
    color: "rgba(255, 255, 255, 0.72)",
  },
  actionLink: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  actionLinkMine: {
    color: "rgba(255, 255, 255, 0.92)",
  },
});
