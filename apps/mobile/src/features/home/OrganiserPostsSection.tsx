import { Image } from "expo-image";
import { BadgeCheck, ChevronRight, MapPin } from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import type { HomeOrganiserPostItem } from "@/src/features/home/homeDataHelpers";
import { HomeFeedCardSkeleton } from "@/src/features/home/UserLoader";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

export type {
  HomeOrganiserPostItem,
  HomeOrganiserPostPhoto,
} from "@/src/features/home/homeDataHelpers";

type Props = {
  posts: HomeOrganiserPostItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onViewAll: () => void;
  onSelectOrganiser: (organiserId: string) => void;
};

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatPublishedDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Instagram-style post card for completed Yatra memories with horizontal
 * swipeable photo carousel and middle-bottom sliding pagination dots.
 */
export function OrganiserPostCard({
  post,
  onSelectOrganiser,
}: {
  post: HomeOrganiserPostItem;
  onSelectOrganiser: (organiserId: string) => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const [carouselWidth, setCarouselWidth] = useState(
    Math.max(screenWidth - 38, 280),
  );
  const [activeSlide, setActiveSlide] = useState(0);

  const logoUrl = mediaUrl(post.organiserLogoPath);
  const dateLabel = formatPublishedDate(post.publishedAt);
  const photoCount = post.photos.length;
  const mediaHeight = Math.round(carouselWidth * 0.76);

  function handleSlideScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (carouselWidth <= 0 || photoCount <= 1) return;
    const x = event.nativeEvent.contentOffset.x;
    const nextIdx = Math.max(
      0,
      Math.min(Math.round(x / carouselWidth), photoCount - 1),
    );
    if (nextIdx !== activeSlide) {
      setActiveSlide(nextIdx);
    }
  }

  return (
    <View style={styles.card}>
      {/* Post Header — taps open the organiser profile */}
      <Pressable
        onPress={() => onSelectOrganiser(post.organiserId)}
        hitSlop={6}
        style={({ pressed }) => [styles.cardHeader, pressed && { opacity: 0.75 }]}
        accessibilityRole="button"
        accessibilityLabel={`View organiser ${post.organiserName}`}
      >
        {logoUrl ? (
          <Image source={{ uri: logoUrl }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={styles.avatarFallback}>
            <Text style={styles.avatarInitials}>{initialsFor(post.organiserName)}</Text>
          </View>
        )}

        <View style={styles.orgMeta}>
          <View style={styles.orgNameRow}>
            <Text style={styles.orgName} numberOfLines={1}>
              {post.organiserName}
            </Text>
            {post.isVerified ? (
              <BadgeCheck
                size={14}
                strokeWidth={2.2}
                color={homeTheme.colors.PRIMARY_PURPLE}
              />
            ) : null}
          </View>
          {dateLabel ? <Text style={styles.dateText}>{dateLabel}</Text> : null}
        </View>
      </Pressable>

      {/* Swipeable Instagram-style Photo Carousel */}
      <View
        style={[styles.mediaViewport, { height: mediaHeight }]}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 0 && w !== carouselWidth) setCarouselWidth(w);
        }}
      >
        <ScrollView
          horizontal
          pagingEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={handleSlideScroll}
          onMomentumScrollEnd={handleSlideScroll}
        >
          {post.photos.map((photo) =>
            photo.url ? (
              <Image
                key={photo.id}
                source={{ uri: photo.url }}
                style={{
                  width: carouselWidth,
                  height: mediaHeight,
                  backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
                }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={180}
              />
            ) : (
              <View
                key={photo.id}
                style={{
                  width: carouselWidth,
                  height: mediaHeight,
                  backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
                }}
              />
            ),
          )}
        </ScrollView>

        {photoCount > 1 ? (
          <View style={styles.dotsOverlay} pointerEvents="none">
            <View style={styles.dotsPill}>
              {post.photos.map((photo, idx) => {
                const active = idx === activeSlide;
                return (
                  <View
                    key={photo.id}
                    style={[
                      styles.dot,
                      active ? styles.dotActive : styles.dotInactive,
                    ]}
                  />
                );
              })}
            </View>
          </View>
        ) : null}
      </View>

      {/* Post Caption & Yatra Info */}
      <View style={styles.yatraBlock}>
        <Text style={styles.yatraTitle} numberOfLines={1}>
          {post.yatraName}
        </Text>
        {post.destinationName ? (
          <View style={styles.locationRow}>
            <MapPin size={12} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <Text style={styles.locationText} numberOfLines={1}>
              {post.destinationName}
            </Text>
          </View>
        ) : null}
        {post.caption ? (
          <Text style={styles.caption} numberOfLines={3}>
            {post.caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Completed Yatra photo posts published by organisers, displayed as Instagram-style
 * carousel cards on the Traveller Home screen (latest 3 shown, rest under View all).
 */
export function OrganiserPostsSection({
  posts,
  loading,
  error,
  onRetry,
  onViewAll,
  onSelectOrganiser,
}: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.sectionTitle}>Organiser Posts</Text>
          <Text style={styles.sectionSubtitle}>Memories from completed Yatras</Text>
        </View>
        <Pressable
          onPress={onViewAll}
          hitSlop={10}
          style={({ pressed }) => [styles.viewAllBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="View all organiser posts"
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
        <View style={styles.statePad}>
          <HomeFeedCardSkeleton />
        </View>
      ) : error ? (
        <View style={styles.statePad}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Could not load organiser posts</Text>
            <Text style={styles.stateBody}>{error}</Text>
            <Pressable
              onPress={onRetry}
              style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        </View>
      ) : posts.length === 0 ? (
        <View style={styles.statePad}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>No organiser posts yet</Text>
            <Text style={styles.stateBody}>
              Photos shared by organisers after completing a Yatra will appear here.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          {posts.map((post) => (
            <OrganiserPostCard
              key={post.id}
              post={post}
              onSelectOrganiser={onSelectOrganiser}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 18,
  },
  headerRow: {
    paddingHorizontal: 18,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTextCol: {
    gap: 1,
    flex: 1,
  },
  sectionTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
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
  list: {
    paddingHorizontal: 18,
    gap: 14,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardHeader: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  avatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  orgMeta: {
    flex: 1,
    gap: 1,
  },
  orgNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  orgName: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    flexShrink: 1,
  },
  dateText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  mediaViewport: {
    width: "100%",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    position: "relative",
  },
  dotsOverlay: {
    position: "absolute",
    bottom: 10,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  dotsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(22, 16, 36, 0.42)",
  },
  dot: {
    borderRadius: 4,
  },
  dotActive: {
    width: 7,
    height: 7,
    backgroundColor: homeTheme.colors.WHITE,
  },
  dotInactive: {
    width: 5.5,
    height: 5.5,
    backgroundColor: "rgba(255, 255, 255, 0.5)",
  },
  yatraBlock: {
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 13,
    gap: 3,
  },
  yatraTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  locationText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flex: 1,
  },
  caption: {
    marginTop: 3,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statePad: {
    paddingHorizontal: 18,
  },
  stateCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    padding: 16,
    alignItems: "flex-start",
    gap: 5,
  },
  stateTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateBody: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  retryText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
