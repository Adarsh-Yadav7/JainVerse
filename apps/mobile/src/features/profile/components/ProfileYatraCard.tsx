import { Calendar, ChevronRight, CreditCard, MapPin, Star } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { MyYatraItem, MyYatraStatusFilter } from "@/src/features/profile/profileHelpers";
import { homeTheme } from "@/src/theme";

type Props = {
  item: MyYatraItem;
  onPressYatra: () => void;
  onPressPay: () => void;
  onPressReview: () => void;
};

function statusTone(category: Exclude<MyYatraStatusFilter, "all">): {
  bg: string;
  fg: string;
} {
  switch (category) {
    case "confirmed":
    case "completed":
      return { bg: "#ECFDF3", fg: homeTheme.colors.SUCCESS };
    case "approved":
      return { bg: "#FEF3C7", fg: "#92400E" };
    case "waitlisted":
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
    case "cancelled":
      return { bg: "#FEF3F2", fg: "#B42318" };
    default:
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
  }
}

/**
 * Yatra status card for the Traveller Profile's "My Yatras" tab.
 */
export function ProfileYatraCard({ item, onPressYatra, onPressPay, onPressReview }: Props) {
  const tone = statusTone(item.category);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleCol}>
          <Text style={styles.title} numberOfLines={2}>
            {item.yatraName}
          </Text>
          <View style={styles.metaRow}>
            <MapPin size={11.5} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <Text style={styles.metaText} numberOfLines={1}>
              {item.organiserName}
              {item.routeLabel ? ` · ${item.routeLabel}` : ""}
            </Text>
          </View>
          {item.dateLabel ? (
            <View style={styles.metaRow}>
              <Calendar size={11.5} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              <Text style={styles.dateText}>{item.dateLabel}</Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
          <Text style={[styles.statusText, { color: tone.fg }]}>{item.statusLabel}</Text>
        </View>
      </View>

      {item.rejectionReason ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteText}>Note: {item.rejectionReason}</Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        {item.canPay && item.interestId ? (
          <Pressable
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
            onPress={onPressPay}
          >
            <CreditCard size={13} strokeWidth={2.1} color={homeTheme.colors.WHITE} />
            <Text style={styles.primaryBtnText}>Pay Now</Text>
          </Pressable>
        ) : null}

        {item.canReview ? (
          <Pressable
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
            onPress={onPressReview}
          >
            <Star size={13} strokeWidth={2.1} color={homeTheme.colors.WHITE} />
            <Text style={styles.primaryBtnText}>Write Review</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.8 }]}
          onPress={onPressYatra}
        >
          <Text style={styles.ghostBtnText}>View Yatra</Text>
          <ChevronRight size={13.5} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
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
    gap: 10,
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
  titleCol: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  dateText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  noteBox: {
    backgroundColor: "#FEF3F2",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noteText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  primaryBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  ghostBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  ghostBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
