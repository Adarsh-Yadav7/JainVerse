import { Image } from "expo-image";
import { Megaphone, Pin } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { formatChatTime } from "@/src/features/chat/chatHelpers";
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
  senderIsAdmin: boolean;
  signedUri: string | null;
  canPin: boolean;
  onPressImage: (uri: string) => void;
  onTogglePin: (item: ChatMessageItem) => void;
};

/**
 * Individual message bubble for Yatra group chats styled in JainVerse's homeTheme.
 */
export function ChatMessageBubble({
  item,
  isMine,
  senderName,
  senderIsAdmin,
  signedUri,
  canPin,
  onPressImage,
  onTogglePin,
}: Props) {
  return (
    <View style={[styles.wrap, isMine ? styles.wrapMine : styles.wrapOther]}>
      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleOther,
          item.is_announcement && !isMine && styles.bubbleAnnouncement,
        ]}
      >
        <View style={styles.senderMetaRow}>
          <Text
            style={[
              styles.senderName,
              isMine && styles.senderNameMine,
              senderIsAdmin && !isMine && styles.senderNameOrg,
            ]}
          >
            {senderName}
            {senderIsAdmin && !isMine ? " · Organiser" : ""}
          </Text>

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
          <Text style={[styles.msgTime, isMine && styles.msgTimeMine]}>
            {formatChatTime(item.created_at)}
          </Text>

          {canPin ? (
            <Pressable onPress={() => onTogglePin(item)} hitSlop={8}>
              <Text style={[styles.actionLink, isMine && styles.actionLinkMine]}>
                {item.is_pinned ? "Unpin" : "Pin"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    marginVertical: 2,
  },
  wrapMine: {
    justifyContent: "flex-end",
  },
  wrapOther: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "82%",
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 5,
  },
  bubbleMine: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderBottomRightRadius: 4,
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
    borderBottomLeftRadius: 4,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  bubbleAnnouncement: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.3)",
  },
  senderMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  senderName: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  senderNameMine: {
    color: "rgba(255, 255, 255, 0.85)",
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
    width: 218,
    height: 168,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  msgImagePlaceholder: {
    width: 218,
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
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  msgTimeMine: {
    color: "rgba(255, 255, 255, 0.72)",
  },
  actionLink: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  actionLinkMine: {
    color: "rgba(255, 255, 255, 0.92)",
  },
});
