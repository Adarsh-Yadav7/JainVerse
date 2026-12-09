import { Image } from "expo-image";
import { BadgeCheck, Camera, ChevronRight, MapPin } from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

export type HomeOrganiserPostPhoto = {
  id: string;
  url: string | null;
  caption: string | null;
};

export type HomeOrganiserPostItem = {
  id: string;
  yatraId: string;
  yatraName: string;
  destinationName: string;
  organiserId: string;
  organiserName: string;
  organiserLogoPath: string | null;
  isVerified: boolean;
  caption: string | null;
  publishedAt: string | null;
  photos: HomeOrganiserPostPhoto[];
};

type Props = {
  posts: HomeOrganiserPostItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectPost: (galleryId: string) => void;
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
 * Completed Yatra photo posts published by organisers, displayed as read-only
 * trip memory cards on the Traveller Home screen.
 */
export function OrganiserPostsSection({
  posts,
  loading,
  error,
  onRetry,
  onSelectPost,
  onSelectOrganiser,
}: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.sectionTitle}>Organiser Posts</Text>
          <Text style={styles.sectionSubtitle}>Memories from completed Yatras</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.statePad}>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonHeader}>
              <View style={styles.skeletonAvatar} />
              <View style={styles.skeletonHeaderLines}>
                <View style={[styles.skeletonLine, { width: "46%", height: 13 }]} />
                <View style={[styles.skeletonLine, { width: "28%", height: 10 }]} />
              </View>
            </View>
            <View style={styles.skeletonImage}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
            </View>
            <View style={styles.skeletonFooter}>
              <View style={[styles.skeletonLine, { width: "62%", height: 14 }]} />
              <View style={[styles.skeletonLine, { width: "38%", height: 11 }]} />
            </View>
          </View>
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
          {posts.map((post) => {
            const logoUrl = mediaUrl(post.organiserLogoPath);
            const dateLabel = formatPublishedDate(post.publishedAt);
            const photoCount = post.photos.length;

            return (
              <Pressable
                key={post.id}
                onPress={() => onSelectPost(post.id)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                accessibilityRole="button"
                accessibilityLabel={`Open photos from ${post.yatraName} by ${post.organiserName}`}
              >
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    onSelectOrganiser(post.organiserId);
                  }}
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

                  <View style={styles.photoCountPill}>
                    <Camera size={12} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={styles.photoCountText}>
                      {photoCount} {photoCount === 1 ? "photo" : "photos"}
                    </Text>
                  </View>
                </Pressable>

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
                    <Text style={styles.caption} numberOfLines={2}>
                      {post.caption}
                    </Text>
                  ) : null}
                </View>

                {photoCount === 1 ? (
                  <View style={styles.singlePhotoWrap}>
                    {post.photos[0]?.url ? (
                      <Image
                        source={{ uri: post.photos[0].url }}
                        style={styles.singlePhoto}
                        contentFit="cover"
                        transition={200}
                      />
                    ) : null}
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.photoStripContent}
                    style={styles.photoStrip}
                  >
                    {post.photos.map((photo) =>
                      photo.url ? (
                        <Image
                          key={photo.id}
                          source={{ uri: photo.url }}
                          style={styles.stripPhoto}
                          contentFit="cover"
                          transition={200}
                        />
                      ) : null,
                    )}
                  </ScrollView>
                )}

                <View style={styles.cardFooter}>
                  <Text style={styles.viewGalleryText}>View trip gallery</Text>
                  <ChevronRight
                    size={15}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                </View>
              </Pressable>
            );
          })}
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
  list: {
    paddingHorizontal: 18,
    gap: 12,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingVertical: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.94,
  },
  cardHeader: {
    paddingHorizontal: 12,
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
  photoCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  photoCountText: {
    fontSize: 11.5,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  yatraBlock: {
    paddingHorizontal: 12,
    marginTop: 10,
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
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 15.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  singlePhotoWrap: {
    marginTop: 10,
    paddingHorizontal: 12,
  },
  singlePhoto: {
    width: "100%",
    aspectRatio: 16 / 8.5,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  photoStrip: {
    marginTop: 10,
  },
  photoStripContent: {
    paddingHorizontal: 12,
    gap: 8,
  },
  stripPhoto: {
    width: 200,
    height: 132,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  cardFooter: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  viewGalleryText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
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
  skeletonCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    overflow: "hidden",
    padding: 12,
    gap: 10,
  },
  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  skeletonAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  skeletonHeaderLines: {
    flex: 1,
    gap: 6,
  },
  skeletonImage: {
    width: "100%",
    aspectRatio: 16 / 8,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonFooter: {
    gap: 6,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
});
