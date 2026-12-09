import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AlertCircle, MessageSquareQuote, Star } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type ReviewItem = {
  id: string;
  yatra_id: string;
  rating: number;
  body: string | null;
  created_at: string;
  yatra_name?: string;
};

export default function OrganiserReviewsScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();
  const { profile } = useSession();

  const [rating, setRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile?.organiserId) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [avg, count, revRes] = await Promise.all([
        rpc<number>("organiser_rating", { p_organiser_id: profile.organiserId }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: profile.organiserId }).catch(() => 0),
        supabase
          .from("reviews")
          .select("id, yatra_id, rating, body, created_at")
          .eq("organiser_id", profile.organiserId)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      if (revRes.error) throw revRes.error;
      const list = (revRes.data ?? []) as ReviewItem[];
      const yatraIds = Array.from(new Set(list.map((r) => r.yatra_id)));
      const yatraNames = new Map<string, string>();
      if (yatraIds.length > 0) {
        const { data: yatras } = await supabase.from("yatras").select("id, name").in("id", yatraIds);
        for (const y of yatras ?? []) {
          yatraNames.set(y.id as string, y.name as string);
        }
      }
      setRating(Number(avg ?? 0));
      setReviewCount(Number(count ?? 0));
      setReviews(list.map((r) => ({ ...r, yatra_name: yatraNames.get(r.yatra_id) ?? "Yatra" })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reviews.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile?.organiserId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
        >
          <View style={styles.heroHeader}>
            <Text style={styles.pageTitle}>Reviews & Ratings</Text>
            <Text style={styles.pageSubtitle}>
              Verified feedback from travellers who completed your Yatras.
            </Text>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.scoreRow}>
              <View style={styles.starCircle}>
                <Star size={24} color="#D97706" fill="#F59E0B" strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryScore}>
                  {reviewCount > 0 ? `${rating.toFixed(1)} / 5.0` : "No ratings yet"}
                </Text>
                <Text style={styles.summaryCount}>
                  {reviewCount} verified {reviewCount === 1 ? "review" : "reviews"}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {loading && reviews.length === 0 ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading reviews...</Text>
            </View>
          ) : reviews.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <MessageSquareQuote
                  size={24}
                  color={homeTheme.colors.PRIMARY_PURPLE}
                  strokeWidth={1.8}
                />
              </View>
              <Text style={styles.stateTitle}>No reviews yet</Text>
              <Text style={styles.stateSub}>
                Travellers can leave a 1–5 star review once a Yatra is marked completed.
              </Text>
            </View>
          ) : (
            reviews.map((item) => (
              <View key={item.id} style={styles.reviewCard}>
                <View style={styles.cardTop}>
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((starIndex) => (
                      <Star
                        key={starIndex}
                        size={15}
                        color={starIndex <= item.rating ? "#D97706" : "#D5CEDF"}
                        fill={starIndex <= item.rating ? "#F59E0B" : "transparent"}
                        strokeWidth={1.8}
                      />
                    ))}
                    <Text style={styles.ratingValue}>{item.rating}/5</Text>
                  </View>
                  <Text style={styles.dateText}>{item.created_at.slice(0, 10)}</Text>
                </View>

                <Text style={styles.yatraName}>{item.yatra_name}</Text>
                <Text style={styles.reviewBody}>{item.body || "No written comment."}</Text>
              </View>
            ))
          )}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/profile");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 12,
  },
  heroHeader: {
    gap: 2,
  },
  pageTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  summaryCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  starCircle: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: "#FEF7E6",
    borderWidth: 1,
    borderColor: "#F9E2AE",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryScore: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  summaryCount: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B4233C",
  },
  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  reviewCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 6,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingValue: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: "#B45309",
    marginLeft: 4,
  },
  dateText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraName: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  reviewBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
