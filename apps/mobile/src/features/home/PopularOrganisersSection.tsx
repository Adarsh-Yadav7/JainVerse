import { Image } from "expo-image";
import { BadgeCheck, ChevronRight, Star } from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mediaUrl } from "@/src/lib/env";
import { homeTheme } from "@/src/theme";

export type PopularOrganiserItem = {
  id: string;
  organiser_name: string;
  logo_path: string | null;
  verification_status: string;
  is_featured: boolean;
  average_rating: number | string | null;
  review_count: number;
  completed_yatras_count: number;
};

type Props = {
  organisers: PopularOrganiserItem[];
  loading: boolean;
  onViewAll: () => void;
  onSelectOrganiser: (organiserId: string) => void;
};

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Popular Organisers section on the Traveller Home screen,
 * backed by `list_popular_organisers`.
 */
export function PopularOrganisersSection({
  organisers,
  loading,
  onViewAll,
  onSelectOrganiser,
}: Props) {
  const visibleOrganisers = organisers.slice(0, 5);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.sectionTitle}>Popular Organisers</Text>
          <Text style={styles.sectionSubtitle}>Trusted community Yatra organisers</Text>
        </View>
        <Pressable
          onPress={onViewAll}
          hitSlop={10}
          style={({ pressed }) => [styles.viewAllBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="View all popular organisers"
        >
          <Text style={styles.viewAllText}>View all</Text>
          <ChevronRight
            size={15}
            strokeWidth={2}
            color={homeTheme.colors.PRIMARY_PURPLE}
          />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.statePad}>
          <View style={styles.loadingCard}>
            <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
          </View>
        </View>
      ) : visibleOrganisers.length === 0 ? (
        <View style={styles.statePad}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No verified organisers yet</Text>
            <Text style={styles.emptyBody}>
              Verified community organisers will appear here soon.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          {visibleOrganisers.map((item) => {
            const logoUri = mediaUrl(item.logo_path);
            const hasReviews = item.review_count > 0;
            const rating = Number(item.average_rating ?? 0);
            const isVerified = item.verification_status === "verified";

            return (
              <Pressable
                key={item.id}
                onPress={() => onSelectOrganiser(item.id)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                accessibilityRole="button"
                accessibilityLabel={`View organiser ${item.organiser_name}`}
              >
                <View style={styles.avatar}>
                  {logoUri ? (
                    <Image source={{ uri: logoUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : (
                    <Text style={styles.avatarInitials}>{initialsFor(item.organiser_name)}</Text>
                  )}
                </View>

                <View style={styles.body}>
                  <View style={styles.nameRow}>
                    <Text style={styles.orgName} numberOfLines={1}>
                      {item.organiser_name}
                    </Text>
                    {isVerified ? (
                      <BadgeCheck
                        size={13.5}
                        strokeWidth={2.2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                      />
                    ) : null}
                  </View>

                  <View style={styles.metaRow}>
                    {hasReviews ? (
                      <View style={styles.ratingInline}>
                        <Star
                          size={11}
                          strokeWidth={2}
                          color={homeTheme.colors.PRIMARY_PURPLE}
                          fill={homeTheme.colors.PRIMARY_PURPLE}
                        />
                        <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
                        <Text style={styles.metaDot}>·</Text>
                      </View>
                    ) : null}
                    <Text style={styles.metaText} numberOfLines={1}>
                      {item.completed_yatras_count}{" "}
                      {item.completed_yatras_count === 1 ? "Yatra" : "Yatras"} completed
                      {hasReviews ? ` · ${item.review_count} reviews` : ""}
                    </Text>
                  </View>
                </View>

                <ChevronRight
                  size={16}
                  strokeWidth={2}
                  color={homeTheme.colors.SECONDARY_TEXT}
                />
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
    flex: 1,
    paddingRight: 8,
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
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  list: {
    paddingHorizontal: 18,
    gap: 8,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.92,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    flex: 1,
    justifyContent: "center",
    gap: 2,
  },
  nameRow: {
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
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginRight: 4,
  },
  ratingText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  metaDot: {
    fontSize: 11,
    lineHeight: 14,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metaText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flexShrink: 1,
  },
  statePad: {
    paddingHorizontal: 18,
  },
  loadingCard: {
    height: 76,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    padding: 14,
    gap: 4,
  },
  emptyTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  emptyBody: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
