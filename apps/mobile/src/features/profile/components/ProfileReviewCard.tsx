import { Pencil, Star } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { RawReviewRow } from "@/src/features/profile/profileHelpers";
import { homeTheme } from "@/src/theme";

export type ReviewViewItem = RawReviewRow & {
  yatraName: string;
  organiserName: string;
};

type Props = {
  item: ReviewViewItem;
  onEdit: () => void;
};

/**
 * Traveller review card for the Traveller Profile's "Reviews" tab.
 */
export function ProfileReviewCard({ item, onEdit }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={1}>
            {item.yatraName}
          </Text>
          <Text style={styles.organiser} numberOfLines={1}>
            {item.organiserName}
          </Text>
        </View>

        <View style={styles.ratingPill}>
          <Star
            size={11.5}
            strokeWidth={2}
            color={homeTheme.colors.PRIMARY_PURPLE}
            fill={homeTheme.colors.PRIMARY_PURPLE}
          />
          <Text style={styles.ratingText}>{item.rating}/5</Text>
        </View>
      </View>

      {item.body ? <Text style={styles.body}>{item.body}</Text> : null}

      <View style={styles.footerRow}>
        <Text style={styles.meta}>
          {item.created_at.slice(0, 10)} · {item.status}
        </Text>
        <Pressable
          onPress={onEdit}
          hitSlop={8}
          style={({ pressed }) => [styles.editLink, pressed && { opacity: 0.75 }]}
        >
          <Pencil size={12} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
          <Text style={styles.editLinkText}>Edit Review</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 8,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  organiser: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
  },
  ratingText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  footerRow: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  meta: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textTransform: "capitalize",
  },
  editLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  editLinkText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
