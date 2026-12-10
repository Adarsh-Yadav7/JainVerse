import { Image } from "expo-image";
import { CalendarDays, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DESTINATION_IMAGE_ASSETS } from "@/src/features/home/destinationAssets";
import {
  formatHomeYatraDates,
  resolveDestinationImageKey,
  type HomeYatraCardItem,
} from "@/src/features/home/homeDataHelpers";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

type Props = {
  item: HomeYatraCardItem;
  width: number;
  imageFailed?: boolean;
  onImageError?: () => void;
  onPress: () => void;
};

/**
 * Swipeable Featured Yatra card displaying 16:9 temple photography, Upcoming badge,
 * title, location, travel dates, and price pill (when available).
 */
export function FeaturedYatraCard({
  item,
  width,
  imageFailed,
  onImageError,
  onPress,
}: Props) {
  const remoteUri = mediaUrl(item.cover_path);
  const useRemote = Boolean(remoteUri) && !imageFailed;
  const fallbackSource =
    DESTINATION_IMAGE_ASSETS[resolveDestinationImageKey(item.destination_name)];

  const numericPrice =
    item.package_price !== null && item.package_price !== undefined
      ? Number(item.package_price)
      : NaN;
  const hasPrice = Number.isFinite(numericPrice) && numericPrice > 0;
  const destinationLabel = item.destination_name || item.starting_city_name;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${destinationLabel}`}
    >
      <View style={styles.imageWrap}>
        <Image
          source={useRemote && remoteUri ? { uri: remoteUri } : fallbackSource}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={180}
          onError={useRemote ? onImageError : undefined}
        />

        <View style={styles.upcomingBadge}>
          <CalendarDays
            size={10}
            strokeWidth={2}
            color={homeTheme.colors.DEEP_PURPLE}
          />
          <Text style={styles.upcomingText}>Upcoming</Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.detailsCol}>
          <Text style={styles.title} numberOfLines={1}>
            {item.name}
          </Text>

          <View style={styles.metaRow}>
            <MapPin
              size={11}
              strokeWidth={1.9}
              color={homeTheme.colors.SECONDARY_TEXT}
            />
            <Text style={styles.metaText} numberOfLines={1}>
              {destinationLabel}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <CalendarDays
              size={11}
              strokeWidth={1.9}
              color={homeTheme.colors.SECONDARY_TEXT}
            />
            <Text style={styles.metaText} numberOfLines={1}>
              {formatHomeYatraDates(item.departure_date, item.return_date)}
            </Text>
          </View>
        </View>

        {hasPrice ? (
          <View style={styles.pricePill}>
            <Text style={styles.priceText}>
              ₹{numericPrice.toLocaleString("en-IN")}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    shadowColor: "#25212D",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pressed: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  imageWrap: {
    width: "100%",
    height: 92,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    position: "relative",
  },
  upcomingBadge: {
    position: "absolute",
    top: 7,
    left: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 3.5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(233, 230, 237, 0.9)",
  },
  upcomingText: {
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  body: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 7,
  },
  detailsCol: {
    gap: 3,
  },
  title: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    marginBottom: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pricePill: {
    alignSelf: "flex-start",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  priceText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
