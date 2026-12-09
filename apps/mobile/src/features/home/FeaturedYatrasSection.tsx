import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { FeaturedYatraCard } from "@/src/features/home/FeaturedYatraCard";
import type { HomeYatraCardItem } from "@/src/features/home/homeDataHelpers";
import { homeTheme } from "@/src/theme";

const CARD_GAP = 12;

type Props = {
  title?: string;
  emptyTitle?: string;
  emptyBody?: string;
  yatras: HomeYatraCardItem[];
  loading: boolean;
  error: string | null;
  failedImages: Record<string, boolean>;
  onImageError: (yatraId: string) => void;
  onRetry: () => void;
  onViewAll: () => void;
  onSelectYatra: (yatraId: string) => void;
};

/**
 * Horizontal swipeable Yatras section backed by Supabase `yatra_cards`,
 * with pagination dots and loading/empty/error states.
 */
export function FeaturedYatrasSection({
  title = "Featured Yatras",
  emptyTitle = "No upcoming Yatras available yet",
  emptyBody = "Published Jain Yatras from verified organisers will appear here shortly.",
  yatras,
  loading,
  error,
  failedImages,
  onImageError,
  onRetry,
  onViewAll,
  onSelectYatra,
}: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.max(screenWidth - 36, 260);
  const snapStride = cardWidth + CARD_GAP;
  const [activeIndex, setActiveIndex] = useState(0);

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = event.nativeEvent.contentOffset.x;
    const idx = Math.round(x / snapStride);
    if (idx >= 0 && idx < yatras.length && idx !== activeIndex) {
      setActiveIndex(idx);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        <Pressable
          onPress={onViewAll}
          hitSlop={10}
          style={({ pressed }) => [styles.viewAllBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="View all featured Yatras"
        >
          <Text style={styles.viewAllText}>View all</Text>
          <ChevronRight
            size={16}
            strokeWidth={2}
            color={homeTheme.colors.PRIMARY_PURPLE}
          />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.carouselPad}>
          <View style={[styles.skeletonCard, { width: cardWidth }]}>
            <View style={styles.skeletonImage}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
            </View>
            <View style={styles.skeletonBody}>
              <View style={[styles.skeletonLine, { width: "68%", height: 18 }]} />
              <View style={[styles.skeletonLine, { width: "48%", height: 13 }]} />
              <View style={[styles.skeletonLine, { width: "40%", height: 13 }]} />
            </View>
          </View>
        </View>
      ) : error ? (
        <View style={styles.carouselPad}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Could not load Featured Yatras</Text>
            <Text style={styles.stateCopy}>{error}</Text>
            <Pressable onPress={onRetry} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Try Again</Text>
            </Pressable>
          </View>
        </View>
      ) : yatras.length === 0 ? (
        <View style={styles.carouselPad}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>{emptyTitle}</Text>
            <Text style={styles.stateCopy}>{emptyBody}</Text>
            <Pressable onPress={onViewAll} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Browse Search</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <FlatList
            data={yatras}
            keyExtractor={(item) => item.id}
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            snapToInterval={snapStride}
            snapToAlignment="start"
            decelerationRate="fast"
            contentContainerStyle={styles.listContent}
            onScroll={handleScroll}
            scrollEventThrottle={32}
            renderItem={({ item }) => (
              <FeaturedYatraCard
                item={item}
                width={cardWidth}
                imageFailed={Boolean(failedImages[item.id])}
                onImageError={() => onImageError(item.id)}
                onPress={() => onSelectYatra(item.id)}
              />
            )}
          />

          {yatras.length > 1 ? (
            <View style={styles.dotsRow}>
              {yatras.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.dot,
                    idx === activeIndex ? styles.dotActive : styles.dotInactive,
                  ]}
                />
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 14,
  },
  headerRow: {
    paddingHorizontal: 18,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  carouselPad: {
    paddingHorizontal: 18,
  },
  listContent: {
    paddingHorizontal: 18,
    gap: CARD_GAP,
  },
  dotsRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  dotInactive: {
    backgroundColor: "#D7CFE6",
  },
  skeletonCard: {
    borderRadius: 16,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
  },
  skeletonImage: {
    width: "100%",
    aspectRatio: 16 / 7.4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonBody: {
    padding: 14,
    gap: 8,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: "#EFEAF7",
  },
  stateCard: {
    borderRadius: 16,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 18,
    alignItems: "center",
    gap: 6,
  },
  stateTitle: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
  stateCopy: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  retryBtnText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});

