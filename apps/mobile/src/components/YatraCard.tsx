import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CalendarIcon, PinIcon, StarBadgeIcon } from "@/src/components/Icons";
import { mediaUrl } from "@/src/lib/env";
import { colors } from "@/src/theme";

export type YatraCardData = {
  id: string;
  name: string;
  destination_name: string;
  starting_city_name: string;
  departure_date: string;
  return_date: string;
  duration_days?: number | null;
  package_price: number | string;
  organiser_name: string;
  organiser_rating: number | string | null;
  organiser_review_count?: number | null;
  confirmed_count: number;
  total_seats: number;
  seats_remaining: number;
  cover_path: string | null;
  verification_status?: string;
  status?: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatYatraDateRange(dep: string, ret: string): string {
  const parse = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return { d: d || 1, m: MONTHS[(m || 1) - 1] ?? "", y: y || 2026 };
  };
  const a = parse(dep);
  const b = parse(ret);
  if (a.y === b.y) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
}

export function YatraCard({
  item,
  onPress,
  showViewDetails = true,
}: {
  item: YatraCardData;
  onPress: () => void;
  showViewDetails?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const cover = mediaUrl(item.cover_path);
  const showFallback = !cover || imgFailed;

  const rating = Number(item.organiser_rating ?? 0);
  const reviewCount = Number(item.organiser_review_count ?? 0);
  const durationDays =
    item.duration_days != null
      ? Math.max(Number(item.duration_days) + 1, 1)
      : Math.max(
          Math.round(
            (new Date(item.return_date).getTime() - new Date(item.departure_date).getTime()) / 86400000,
          ) + 1,
          1,
        );
  const soldOut = item.seats_remaining <= 0 || item.status === "registration_closed";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.starting_city_name} to ${item.destination_name}`}
    >
      <View style={styles.coverWrap}>
        {showFallback ? (
          <View style={styles.imageFallback}>
            <Text style={styles.fallbackTitle}>{item.destination_name}</Text>
            <Text style={styles.fallbackSub}>Cover photo unavailable</Text>
          </View>
        ) : (
          <Image
            source={{ uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            onError={() => setImgFailed(true)}
          />
        )}

        {reviewCount > 0 ? (
          <View style={styles.ratingBadge}>
            <StarBadgeIcon size={11} />
            <Text style={styles.ratingValue}>{rating.toFixed(1)}</Text>
            <Text style={styles.ratingCount}>({reviewCount})</Text>
          </View>
        ) : rating > 0 ? (
          <View style={styles.ratingBadge}>
            <StarBadgeIcon size={11} />
            <Text style={styles.ratingValue}>{rating.toFixed(1)}</Text>
          </View>
        ) : null}

        {item.verification_status === "verified" ? (
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedText}>Verified</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.organiser} numberOfLines={1}>
          By {item.organiser_name}
        </Text>

        <View style={styles.metaGroup}>
          <View style={styles.metaRow}>
            <PinIcon color={colors.purple} size={13} />
            <Text style={styles.routeText} numberOfLines={1}>
              {item.starting_city_name} → {item.destination_name}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <CalendarIcon color={colors.purple} size={13} />
            <Text style={styles.metaText} numberOfLines={1}>
              {formatYatraDateRange(item.departure_date, item.return_date)}
            </Text>
            <Text style={styles.metaDot}>·</Text>
            <Text style={styles.durationText}>{durationDays} Days</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={{ flex: 1 }}>
            <View style={styles.priceRow}>
              <Text style={styles.price}>₹{Number(item.package_price).toLocaleString("en-IN")}</Text>
              <Text style={styles.priceUnit}> / person</Text>
            </View>
            <View style={[styles.seatsPill, soldOut && styles.soldOutPill]}>
              <View style={[styles.seatsDot, soldOut && styles.soldOutDot]} />
              <Text style={[styles.seatsText, soldOut && styles.soldOutText]}>
                {item.seats_remaining <= 0
                  ? "Sold Out"
                  : item.status === "registration_closed"
                    ? "Registration Closed"
                    : `${item.confirmed_count} / ${item.total_seats} Seats · ${item.seats_remaining} left`}
              </Text>
            </View>
          </View>

          {showViewDetails ? (
            <View style={styles.detailsBtn}>
              <Text style={styles.detailsBtnText}>View Details →</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E6DCF2",
    shadowColor: "#21182B",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  coverWrap: {
    height: 156,
    width: "100%",
    backgroundColor: colors.purpleSoft,
  },
  imageFallback: {
    flex: 1,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  fallbackTitle: { fontSize: 15, fontWeight: "700", color: colors.purpleDark },
  fallbackSub: { marginTop: 2, fontSize: 11.5, color: colors.muted },
  ratingBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderWidth: 1,
    borderColor: colors.line,
  },
  ratingValue: { fontSize: 12, fontWeight: "700", color: colors.ink },
  ratingCount: { fontSize: 11, color: colors.muted },
  verifiedBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(64,19,111,0.88)",
  },
  verifiedText: { fontSize: 11, fontWeight: "700", color: colors.white },
  body: { padding: 14 },
  name: { fontSize: 17, lineHeight: 22, fontWeight: "700", color: colors.ink },
  organiser: { marginTop: 2, fontSize: 12.5, color: colors.muted },
  metaGroup: { marginTop: 10, gap: 6 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  routeText: { fontSize: 13, fontWeight: "600", color: colors.ink, flex: 1 },
  metaText: { fontSize: 12.5, color: colors.ink, flexShrink: 1 },
  metaDot: { fontSize: 12.5, color: colors.muted },
  durationText: { fontSize: 12.5, fontWeight: "600", color: colors.purpleDark },
  footer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 10,
  },
  priceRow: { flexDirection: "row", alignItems: "baseline" },
  price: { fontSize: 17, fontWeight: "700", color: colors.purpleDark },
  priceUnit: { fontSize: 12, color: colors.muted, fontWeight: "500" },
  seatsPill: {
    marginTop: 6,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.successSoft,
  },
  seatsDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  seatsText: { fontSize: 11, fontWeight: "600", color: colors.success },
  soldOutPill: { backgroundColor: "#FEE2E2" },
  soldOutDot: { backgroundColor: "#B91C1C" },
  soldOutText: { color: "#B91C1C" },
  detailsBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: "#E5D7F4",
  },
  detailsBtnText: { fontSize: 12, fontWeight: "700", color: colors.purpleDark },
});
