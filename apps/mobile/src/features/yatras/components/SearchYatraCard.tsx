import { Image } from "expo-image";
import { BadgeCheck, Calendar, ChevronRight, MapPin, Star, Users } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatYatraDateRange, type YatraCardData } from "@/src/components/YatraCard";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

type Props = {
  item: YatraCardData;
  onPress: () => void;
};

/**
 * Search result card styled in JainVerse's homeTheme (clean white card, subtle
 * border/shadow, lavender badges, and compact Poppins typography).
 */
export function SearchYatraCard({ item, onPress }: Props) {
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
            (new Date(item.return_date).getTime() - new Date(item.departure_date).getTime()) /
              86400000,
          ) + 1,
          1,
        );
  const soldOut = item.seats_remaining <= 0 || item.status === "registration_closed";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.starting_city_name} to ${item.destination_name}`}
    >
      <View style={styles.coverWrap}>
        {showFallback ? (
          <View style={styles.imageFallback}>
            <Text style={styles.fallbackTitle} numberOfLines={1}>
              {item.destination_name}
            </Text>
            <Text style={styles.fallbackSub}>Sacred Yatra Journey</Text>
          </View>
        ) : (
          <Image
            source={{ uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={180}
            onError={() => setImgFailed(true)}
          />
        )}

        <View style={styles.topBadgeRow}>
          {item.verification_status === "verified" ? (
            <View style={styles.glassBadge}>
              <BadgeCheck size={12} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.glassBadgeText}>Verified</Text>
            </View>
          ) : (
            <View />
          )}

          {reviewCount > 0 || rating > 0 ? (
            <View style={styles.glassBadge}>
              <Star
                size={11}
                strokeWidth={2}
                color={homeTheme.colors.PRIMARY_PURPLE}
                fill={homeTheme.colors.PRIMARY_PURPLE}
              />
              <Text style={styles.glassBadgeText}>
                {rating.toFixed(1)}
                {reviewCount > 0 ? ` (${reviewCount})` : ""}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.pricePill}>
            <Text style={styles.priceText}>
              ₹{Number(item.package_price).toLocaleString("en-IN")}
            </Text>
          </View>
        </View>

        <Text style={styles.organiserText} numberOfLines={1}>
          By {item.organiser_name}
        </Text>

        <View style={styles.metaStack}>
          <View style={styles.metaRow}>
            <MapPin size={12.5} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={styles.metaText} numberOfLines={1}>
              {item.starting_city_name} → {item.destination_name}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Calendar size={12.5} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <Text style={styles.metaText} numberOfLines={1}>
              {formatYatraDateRange(item.departure_date, item.return_date)} · {durationDays} Days
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={[styles.seatsBadge, soldOut && styles.soldOutBadge]}>
            <Users
              size={11.5}
              strokeWidth={2}
              color={soldOut ? "#B42318" : homeTheme.colors.SUCCESS}
            />
            <Text style={[styles.seatsText, soldOut && styles.soldOutText]}>
              {item.seats_remaining <= 0
                ? "Sold Out"
                : item.status === "registration_closed"
                  ? "Registration Closed"
                  : `${item.seats_remaining} seats left`}
            </Text>
          </View>

          <View style={styles.ctaWrap}>
            <Text style={styles.ctaText}>View details</Text>
            <ChevronRight size={14} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.94,
  },
  coverWrap: {
    width: "100%",
    aspectRatio: 16 / 7.8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    position: "relative",
  },
  imageFallback: {
    ...StyleSheet.absoluteFill,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    gap: 2,
  },
  fallbackTitle: {
    fontSize: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  fallbackSub: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  topBadgeRow: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  glassBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
  },
  glassBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  body: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  pricePill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  priceText: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  organiserText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metaStack: {
    gap: 4,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  footer: {
    marginTop: 4,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  seatsBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#ECFDF3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  soldOutBadge: {
    backgroundColor: "#FEF3F2",
  },
  seatsText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SUCCESS,
  },
  soldOutText: {
    color: "#B42318",
  },
  ctaWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  ctaText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
