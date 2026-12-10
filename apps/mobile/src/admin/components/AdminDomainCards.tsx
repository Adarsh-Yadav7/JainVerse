import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRightIcon, MoreDotsIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminAvatar,
  AdminButton,
  AdminCard,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";

export function AdminOrganiserCard({
  organiserName,
  logoPath,
  cityName,
  verificationStatus,
  accountStatus,
  isFeatured,
  yatraCount,
  averageRating,
  reviewCount,
  email,
  mobile,
  upiId,
  hasQr,
  openComplaintsCount,
  blockedReason,
  onInspect,
  onOpenMenu,
}: {
  organiserName: string;
  logoPath?: string | null;
  cityName?: string | null;
  verificationStatus: string;
  accountStatus: string;
  isFeatured?: boolean;
  yatraCount: number;
  averageRating: number;
  reviewCount: number;
  email?: string | null;
  mobile?: string | null;
  upiId?: string | null;
  hasQr?: boolean;
  openComplaintsCount?: number;
  blockedReason?: string | null;
  onInspect: () => void;
  onOpenMenu: () => void;
}) {
  return (
    <AdminCard>
      <View style={s.topRow}>
        <Pressable
          onPress={onInspect}
          style={({ pressed }) => [s.headerPress, pressed && { opacity: 0.78 }]}
          accessibilityRole="button"
          accessibilityLabel={`Inspect ${organiserName}`}
        >
          <AdminAvatar name={organiserName} path={logoPath} size={42} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={adminType.cardHeading} numberOfLines={1}>
              {organiserName}
            </Text>
            <Text style={adminType.supporting} numberOfLines={1}>
              {cityName || "No city"} · {yatraCount} {yatraCount === 1 ? "Yatra" : "Yatras"}
              {reviewCount > 0 ? ` · ${Number(averageRating).toFixed(1)} ★ (${reviewCount})` : ""}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={onOpenMenu}
          hitSlop={8}
          style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${organiserName}`}
        >
          <MoreDotsIcon color={adminColors.deepPurple} size={17} />
        </Pressable>
      </View>

      <View style={s.badgeRow}>
        <AdminStatusBadge label={verificationStatus} />
        <AdminStatusBadge label={accountStatus} />
        {isFeatured ? <AdminStatusBadge label="Featured" tone="primary" /> : null}
        {(openComplaintsCount ?? 0) > 0 ? (
          <AdminStatusBadge
            label={`${openComplaintsCount} open ${openComplaintsCount === 1 ? "complaint" : "complaints"}`}
            tone="warning"
          />
        ) : null}
      </View>

      <View style={s.metaBlock}>
        {email || mobile ? (
          <Text style={adminType.supporting} numberOfLines={1}>
            {[email, mobile].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        <Text style={adminType.supporting} numberOfLines={1}>
          UPI: {upiId || "Not set"} · {hasQr ? "QR uploaded" : "No QR"}
        </Text>
        {blockedReason ? (
          <Text style={s.warningNote} numberOfLines={2}>
            Block reason: {blockedReason}
          </Text>
        ) : null}
      </View>

      <View style={s.footerRow}>
        <Pressable
          onPress={onInspect}
          style={({ pressed }) => [s.inspectBtn, pressed && { opacity: 0.72 }]}
        >
          <Text style={s.inspectText}>Inspect profile & Yatras</Text>
          <ChevronRightIcon color={adminColors.primary} size={14} />
        </Pressable>
      </View>
    </AdminCard>
  );
}

export function AdminYatraCard({
  name,
  organiserName,
  startingCity,
  destination,
  departureDate,
  returnDate,
  price,
  confirmedCount,
  totalSeats,
  interestedCount,
  complaintCount,
  statusLabel,
  moderationReason,
  cancellationReason,
  onInspect,
  onOpenMenu,
}: {
  name: string;
  organiserName: string;
  startingCity: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  price: number;
  confirmedCount: number;
  totalSeats: number;
  interestedCount: number;
  complaintCount: number;
  statusLabel: string;
  moderationReason?: string | null;
  cancellationReason?: string | null;
  onInspect: () => void;
  onOpenMenu: () => void;
}) {
  return (
    <AdminCard>
      <View style={s.topRow}>
        <Pressable
          onPress={onInspect}
          style={({ pressed }) => [{ flex: 1, minWidth: 0, gap: 2 }, pressed && { opacity: 0.78 }]}
          accessibilityRole="button"
          accessibilityLabel={`Inspect ${name}`}
        >
          <Text style={adminType.cardHeading} numberOfLines={1}>
            {name}
          </Text>
          <Text style={adminType.supporting} numberOfLines={1}>
            {startingCity} → {destination} · {organiserName}
          </Text>
        </Pressable>

        <View style={s.rightTopControls}>
          <AdminStatusBadge label={statusLabel} />
          <Pressable
            onPress={onOpenMenu}
            hitSlop={8}
            style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={`Actions for ${name}`}
          >
            <MoreDotsIcon color={adminColors.deepPurple} size={17} />
          </Pressable>
        </View>
      </View>

      <View style={s.statsStrip}>
        <View style={s.statCell}>
          <Text style={s.statVal}>₹{Number(price).toLocaleString("en-IN")}</Text>
          <Text style={s.statKey}>Package</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statCell}>
          <Text style={s.statVal}>
            {confirmedCount}/{totalSeats}
          </Text>
          <Text style={s.statKey}>Confirmed</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statCell}>
          <Text style={s.statVal}>{interestedCount}</Text>
          <Text style={s.statKey}>Interested</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statCell}>
          <Text style={[s.statVal, complaintCount > 0 && { color: adminColors.destructive }]}>
            {complaintCount}
          </Text>
          <Text style={s.statKey}>Complaints</Text>
        </View>
      </View>

      <Text style={adminType.supporting} numberOfLines={1}>
        Dates: {departureDate} to {returnDate}
      </Text>

      {moderationReason ? (
        <Text style={s.warningNote} numberOfLines={2}>
          Hidden reason: {moderationReason}
        </Text>
      ) : null}
      {cancellationReason ? (
        <Text style={s.warningNote} numberOfLines={2}>
          Cancellation reason: {cancellationReason}
        </Text>
      ) : null}

      <View style={s.footerRow}>
        <Pressable
          onPress={onInspect}
          style={({ pressed }) => [s.inspectBtn, pressed && { opacity: 0.72 }]}
        >
          <Text style={s.inspectText}>Participants, payments & details</Text>
          <ChevronRightIcon color={adminColors.primary} size={14} />
        </Pressable>
      </View>
    </AdminCard>
  );
}

export function AdminTransactionCard({
  amount,
  status,
  travellerName,
  yatraName,
  organiserName,
  provider,
  method,
  txId,
  providerPaymentId,
  receiptNumber,
  createdAt,
  refundStatus,
  refundReference,
  refundReason,
  busy = false,
  onInspect,
  onInitiateRefund,
  onConfirmRefund,
}: {
  amount: number;
  status: string;
  travellerName: string;
  yatraName: string;
  organiserName: string;
  provider: string;
  method: string;
  txId: string;
  providerPaymentId?: string | null;
  receiptNumber?: string | null;
  createdAt: string;
  refundStatus: string;
  refundReference?: string | null;
  refundReason?: string | null;
  busy?: boolean;
  onInspect?: () => void;
  onInitiateRefund?: () => void;
  onConfirmRefund?: () => void;
}) {
  return (
    <AdminCard>
      <Pressable
        onPress={onInspect}
        disabled={!onInspect}
        style={({ pressed }) => [{ gap: 5 }, pressed && onInspect && { opacity: 0.78 }]}
      >
        <View style={s.topRow}>
          <Text style={s.txAmount}>₹{Number(amount).toLocaleString("en-IN")}</Text>
          <View style={s.badgeRow}>
            <AdminStatusBadge label={status} />
            {refundStatus !== "none" ? (
              <AdminStatusBadge
                label={`Refund: ${refundStatus}`}
                tone={refundStatus === "initiated" ? "warning" : "info"}
              />
            ) : null}
          </View>
        </View>

        <Text style={adminType.cardHeading} numberOfLines={1}>
          {travellerName} · {yatraName}
        </Text>
        <Text style={adminType.supporting} numberOfLines={1}>
          {organiserName} · {provider.toUpperCase()} ({method}) · {createdAt.slice(0, 10)}
        </Text>
        <Text style={s.monoMeta} numberOfLines={1}>
          Tx {txId.slice(0, 8)} · Ref: {providerPaymentId || "—"} · Receipt: {receiptNumber || "—"}
        </Text>
        {refundReference ? (
          <Text style={s.monoMeta} numberOfLines={1}>
            Refund ref: {refundReference}
          </Text>
        ) : null}
        {refundReason ? (
          <Text style={adminType.supporting} numberOfLines={2}>
            Refund reason: {refundReason}
          </Text>
        ) : null}
      </Pressable>

      {status === "successful" && (onInitiateRefund || onConfirmRefund) ? (
        <View style={s.txActions}>
          {onInitiateRefund && refundStatus !== "initiated" && refundStatus !== "processed" ? (
            <View style={{ flex: 1 }}>
              <AdminButton
                label="Initiate refund"
                variant="outline"
                size="sm"
                busy={busy}
                onPress={onInitiateRefund}
              />
            </View>
          ) : null}
          {onConfirmRefund && refundStatus !== "processed" ? (
            <View style={{ flex: 1 }}>
              <AdminButton
                label="Confirm provider ref"
                variant="secondary"
                size="sm"
                busy={busy}
                onPress={onConfirmRefund}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </AdminCard>
  );
}

const s = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  rightTopControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  menuBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  metaBlock: {
    gap: 2,
  },
  warningNote: {
    fontFamily: adminFonts.medium,
    fontSize: 11.5,
    color: adminColors.destructive,
    fontWeight: "500",
  },
  footerRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: adminColors.border,
    paddingTop: 9,
    marginTop: 2,
  },
  inspectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inspectText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: adminColors.primary,
  },
  statsStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: adminColors.background,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: adminColors.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: adminColors.border,
  },
  statVal: {
    fontFamily: adminFonts.heading,
    fontSize: 12.5,
    fontWeight: "700",
    color: adminColors.foreground,
    fontVariant: ["tabular-nums"],
  },
  statKey: {
    fontFamily: adminFonts.body,
    fontSize: 10.5,
    color: adminColors.mutedForeground,
  },
  txAmount: {
    fontFamily: adminFonts.heading,
    fontSize: 16,
    fontWeight: "700",
    color: adminColors.deepPurple,
    fontVariant: ["tabular-nums"],
  },
  monoMeta: {
    fontFamily: adminFonts.mono,
    fontSize: 11,
    color: adminColors.mutedForeground,
  },
  txActions: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 3,
  },
});
