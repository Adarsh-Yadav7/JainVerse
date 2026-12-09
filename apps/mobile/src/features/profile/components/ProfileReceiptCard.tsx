import { ChevronRight, Receipt } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { RawPaymentRow } from "@/src/features/profile/profileHelpers";
import { homeTheme } from "@/src/theme";

export type ReceiptViewItem = RawPaymentRow & {
  yatraName: string;
  routeLabel: string;
  bookingStatus: string;
};

type Props = {
  item: ReceiptViewItem;
  onPressDetails: () => void;
};

/**
 * Payment receipt card for the Traveller Profile's "Receipts" tab.
 */
export function ProfileReceiptCard({ item, onPressDetails }: Props) {
  const isSucceeded = item.status === "succeeded";

  return (
    <Pressable
      onPress={onPressDetails}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.93 }]}
    >
      <View style={styles.topRow}>
        <View style={styles.iconBox}>
          <Receipt size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
        </View>

        <View style={styles.bodyCol}>
          <Text style={styles.title} numberOfLines={1}>
            {item.yatraName}
          </Text>
          <Text style={styles.amount}>
            ₹{Number(item.amount).toLocaleString("en-IN")}
          </Text>
          <Text style={styles.meta}>
            {item.created_at.slice(0, 10)} · Booking: {item.bookingStatus}
          </Text>
        </View>

        <View
          style={[
            styles.statusPill,
            { backgroundColor: isSucceeded ? "#ECFDF3" : homeTheme.colors.LIGHT_LAVENDER },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: isSucceeded ? homeTheme.colors.SUCCESS : homeTheme.colors.PRIMARY_PURPLE },
            ]}
          >
            {item.status}
          </Text>
        </View>
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.receiptRef} numberOfLines={1}>
          {item.receipt_number || "Pending receipt"}
        </Text>
        <View style={styles.detailsLink}>
          <Text style={styles.detailsLinkText}>Receipt Details</Text>
          <ChevronRight size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
        </View>
      </View>
    </Pressable>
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
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  bodyCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  amount: {
    fontSize: 15.5,
    lineHeight: 20,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  meta: {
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
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  footerRow: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  receiptRef: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  detailsLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  detailsLinkText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
