import { formatPlaceDisplay } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AtSign,
  BadgeCheck,
  Calendar,
  Camera,
  ChevronRight,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquareText,
  Star,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StorageImage } from "@/src/components/StorageImage";
import type { YatraCardData } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { SearchYatraCard } from "@/src/features/yatras/components/SearchYatraCard";
import { resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Organiser = {
  id: string;
  organiser_name: string;
  business_name: string | null;
  description: string | null;
  logo_path: string | null;
  verification_status: string;
  instagram_url: string | null;
  website_url: string | null;
  public_city_id: string | null;
};

type Gallery = {
  id: string;
  yatra_id: string;
  caption: string | null;
  published_at: string | null;
  yatra_name: string;
  photos: { id: string; url: string | null }[];
};

type Review = { id: string; rating: number; body: string | null; created_at: string };

type SectionTab = "all" | "yatras" | "galleries" | "reviews";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatShortDate(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function OrganiserPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [org, setOrg] = useState<Organiser | null>(null);
  const [cityName, setCityName] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [upcoming, setUpcoming] = useState<YatraCardData[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeTab, setActiveTab] = useState<SectionTab>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const [orgRes, ratingVal, countVal, upcomingRes, completedRes, galRes, revRes] =
      await Promise.all([
        supabase
          .from("organisers")
          .select(
            "id, organiser_name, business_name, description, logo_path, verification_status, instagram_url, website_url, public_city_id",
          )
          .eq("id", id)
          .maybeSingle(),
        rpc<number>("organiser_rating", { p_organiser_id: id }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: id }).catch(() => 0),
        supabase
          .from("yatra_cards")
          .select("*")
          .eq("organiser_id", id)
          .eq("status", "published")
          .gte("departure_date", today)
          .order("departure_date")
          .limit(50),
        supabase
          .from("yatra_cards")
          .select("id", { count: "exact", head: true })
          .eq("organiser_id", id)
          .eq("status", "completed"),
        supabase
          .from("organiser_yatra_galleries")
          .select("id, yatra_id, caption, published_at")
          .eq("organiser_id", id)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(12),
        supabase
          .from("reviews")
          .select("id, rating, body, created_at")
          .eq("organiser_id", id)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

    const orgData = (orgRes.data as Organiser | null) ?? null;
    setOrg(orgData);
    setRating(Number(ratingVal ?? 0));
    setReviewCount(Number(countVal ?? 0));
    setCompletedCount(completedRes.count ?? 0);
    setUpcoming((upcomingRes.data ?? []) as YatraCardData[]);
    setReviews((revRes.data ?? []) as Review[]);

    if (orgData?.public_city_id) {
      const { data: city } = await supabase
        .from("cities")
        .select("name, state, country")
        .eq("id", orgData.public_city_id)
        .maybeSingle();
      if (city && (city as { name?: string }).name) {
        const c = city as { name: string; state?: string | null; country?: string | null };
        setCityName(
          c.state
            ? formatPlaceDisplay({ name: c.name, state: c.state, country: c.country || "India" })
            : c.name,
        );
      } else {
        setCityName(null);
      }
    } else {
      setCityName(null);
    }

    const rawGals = (galRes.data ?? []) as {
      id: string;
      yatra_id: string;
      caption: string | null;
      published_at: string | null;
    }[];

    if (rawGals.length > 0) {
      const galIds = rawGals.map((g) => g.id);
      const yatraIds = Array.from(new Set(rawGals.map((g) => g.yatra_id)));
      const [photosRes, yatrasRes] = await Promise.all([
        supabase
          .from("organiser_yatra_photos")
          .select("id, gallery_id, storage_path, thumbnail_path, medium_path, sort_order")
          .in("gallery_id", galIds)
          .order("sort_order"),
        supabase.from("yatras").select("id, name").in("id", yatraIds),
      ]);

      const nameByYatra = new Map(
        (yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]),
      );
      const photosByGal = new Map<string, { id: string; url: string | null }[]>();
      for (const p of photosRes.data ?? []) {
        const gid = p.gallery_id as string;
        const list = photosByGal.get(gid) ?? [];
        list.push({
          id: p.id as string,
          url: resolveVariantUrl(
            {
              storage_path: p.storage_path as string | null,
              thumbnail_path: p.thumbnail_path as string | null,
              medium_path: p.medium_path as string | null,
            },
            "medium",
          ),
        });
        photosByGal.set(gid, list);
      }

      setGalleries(
        rawGals.map((g) => ({
          ...g,
          yatra_name: nameByYatra.get(g.yatra_id) ?? "Completed Yatra",
          photos: photosByGal.get(g.id) ?? [],
        })),
      );
    } else {
      setGalleries([]);
    }

    setLoading(false);
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([load(), refreshUnreadNotifications()]);
    setRefreshing(false);
  }

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = Math.max(insets.bottom, 16) + 20;

  if (loading) {
    return (
      <View style={s.root}>
        <TravellerHomeNavbar
          backdropOpacity={backdropOpacity}
          unreadCount={unreadNotificationsCount}
          showBack
        />
        <View style={[s.centerState, { paddingTop: navbarHeight }]}>
          <View style={s.loadingIconBox}>
            <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
          </View>
          <Text style={s.stateTitle}>Loading organiser profile…</Text>
          <Text style={s.stateSub}>Fetching upcoming Yatras, galleries, and reviews</Text>
        </View>
      </View>
    );
  }

  if (!org) {
    return (
      <View style={s.root}>
        <TravellerHomeNavbar
          backdropOpacity={backdropOpacity}
          unreadCount={unreadNotificationsCount}
          showBack
        />
        <View style={[s.centerState, { paddingTop: navbarHeight }]}>
          <Text style={s.stateTitle}>Organiser not found</Text>
          <Text style={s.stateSub}>This organiser profile is currently unavailable.</Text>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/user/home"))}
            style={s.backBtnFallback}
          >
            <Text style={s.backBtnFallbackText}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isVerified = org.verification_status === "verified";
  const showBusiness =
    Boolean(org.business_name?.trim()) &&
    org.business_name?.trim().toLowerCase() !== org.organiser_name.trim().toLowerCase();

  const tabs: { key: SectionTab; label: string }[] = [
    { key: "all", label: "Overview" },
    { key: "yatras", label: "Yatras" },
    { key: "galleries", label: "Memories" },
    { key: "reviews", label: "Reviews" },
  ];

  const showYatras = activeTab === "all" || activeTab === "yatras";
  const showGalleries = activeTab === "all" || activeTab === "galleries";
  const showReviews = activeTab === "all" || activeTab === "reviews";

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        {/* Top Lavender Hero Header */}
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.heroWrap, { paddingTop: navbarHeight + 8 }]}
        >
          <View style={s.profileCard}>
            <View style={s.profileHeaderRow}>
              <StorageImage
                path={org.logo_path}
                style={s.logo}
                contentFit="cover"
                fallback={
                  <View style={[s.logo, s.logoFallback]}>
                    <Text style={s.logoInitials}>{initialsFor(org.organiser_name)}</Text>
                  </View>
                }
              />

              <View style={s.identityCol}>
                <View style={s.nameRow}>
                  <Text style={s.orgName} numberOfLines={2}>
                    {org.organiser_name}
                  </Text>
                  {isVerified ? (
                    <BadgeCheck
                      size={16}
                      strokeWidth={2.2}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                    />
                  ) : null}
                </View>

                {showBusiness ? (
                  <Text style={s.businessName} numberOfLines={1}>
                    {org.business_name}
                  </Text>
                ) : null}

                {cityName ? (
                  <View style={s.cityRow}>
                    <MapPin size={12} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <Text style={s.cityText} numberOfLines={1}>
                      {cityName}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* 3-Column Metrics Strip */}
            <View style={s.metricsRow}>
              <View style={s.metricBox}>
                <View style={s.metricValRow}>
                  <Star
                    size={13}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                    fill={reviewCount > 0 ? homeTheme.colors.PRIMARY_PURPLE : "transparent"}
                  />
                  <Text style={s.metricValue}>
                    {reviewCount > 0 ? rating.toFixed(1) : "New"}
                  </Text>
                </View>
                <Text style={s.metricLabel}>
                  {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
                </Text>
              </View>

              <View style={s.metricDivider} />

              <View style={s.metricBox}>
                <Text style={s.metricValue}>{completedCount}</Text>
                <Text style={s.metricLabel}>Completed</Text>
              </View>

              <View style={s.metricDivider} />

              <View style={s.metricBox}>
                <Text style={s.metricValue}>{upcoming.length}</Text>
                <Text style={s.metricLabel}>Upcoming</Text>
              </View>
            </View>

            {org.description ? <Text style={s.desc}>{org.description}</Text> : null}

            {org.instagram_url || org.website_url ? (
              <View style={s.socialRow}>
                {org.instagram_url ? (
                  <Pressable
                    onPress={() => void Linking.openURL(org.instagram_url!)}
                    style={({ pressed }) => [s.socialBtn, pressed && { opacity: 0.8 }]}
                  >
                    <AtSign size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.socialBtnText}>Instagram</Text>
                    <ExternalLink size={12} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </Pressable>
                ) : null}
                {org.website_url ? (
                  <Pressable
                    onPress={() => void Linking.openURL(org.website_url!)}
                    style={({ pressed }) => [s.socialBtn, pressed && { opacity: 0.8 }]}
                  >
                    <Globe size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.socialBtnText}>Website</Text>
                    <ExternalLink size={12} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </LinearGradient>

        {/* Segmented Section Tabs */}
        <View style={s.tabWrap}>
          <View style={s.segmentedBar}>
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={({ pressed }) => [
                    s.segmentItem,
                    active && s.segmentItemActive,
                    pressed && !active && { opacity: 0.75 },
                  ]}
                >
                  <Text
                    style={[s.segmentText, active && s.segmentTextActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={s.sectionsBody}>
          {/* Upcoming Yatras Section */}
          {showYatras ? (
            <View style={s.sectionBlock}>
              <View style={s.sectionHead}>
                <View style={s.sectionHeadLeft}>
                  <Calendar size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.sectionTitle}>Upcoming Yatras</Text>
                </View>
                {upcoming.length > 0 ? (
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: "/user/search",
                        params: { organiserQuery: org.organiser_name },
                      })
                    }
                    hitSlop={10}
                    style={({ pressed }) => [s.viewAllBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={s.viewAllText}>View all</Text>
                    <ChevronRight
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                    />
                  </Pressable>
                ) : null}
              </View>

              {upcoming.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyText}>No upcoming Yatras listed right now.</Text>
                </View>
              ) : (
                <View style={s.cardsList}>
                  {(activeTab === "all" ? upcoming.slice(0, 3) : upcoming).map((item) => (
                    <SearchYatraCard
                      key={item.id}
                      item={item}
                      onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: item.id } })}
                    />
                  ))}
                  {activeTab === "all" && upcoming.length > 3 ? (
                    <Pressable
                      onPress={() => setActiveTab("yatras")}
                      style={({ pressed }) => [s.seeAllBtn, pressed && { opacity: 0.85 }]}
                    >
                      <Text style={s.seeAllText}>
                        See all {upcoming.length} upcoming Yatras
                      </Text>
                      <ChevronRight
                        size={15}
                        strokeWidth={2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                      />
                    </Pressable>
                  ) : null}
                </View>
              )}
            </View>
          ) : null}

          {/* Post-Yatra Memories / Galleries Section */}
          {showGalleries ? (
            <View style={s.sectionBlock}>
              <View style={s.sectionHead}>
                <View style={s.sectionHeadLeft}>
                  <Camera size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.sectionTitle}>Yatra Photo Galleries</Text>
                </View>
              </View>

              {galleries.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyText}>
                    No completed Yatra photo galleries published yet.
                  </Text>
                </View>
              ) : (
                <View style={s.cardsList}>
                  {galleries.map((gal) => {
                    const photoCount = gal.photos.length;
                    const dateLabel = formatShortDate(gal.published_at);

                    return (
                      <Pressable
                        key={gal.id}
                        onPress={() =>
                          router.push({
                            pathname: "/user/gallery/[galleryId]",
                            params: { galleryId: gal.id },
                          })
                        }
                        style={({ pressed }) => [s.galleryCard, pressed && { opacity: 0.93 }]}
                      >
                        <View style={s.galleryCardHead}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={s.galleryTitle} numberOfLines={1}>
                              {gal.yatra_name}
                            </Text>
                            {dateLabel ? <Text style={s.galleryDate}>{dateLabel}</Text> : null}
                          </View>

                          <View style={s.photoCountPill}>
                            <Camera
                              size={11.5}
                              strokeWidth={2}
                              color={homeTheme.colors.PRIMARY_PURPLE}
                            />
                            <Text style={s.photoCountText}>
                              {photoCount} {photoCount === 1 ? "photo" : "photos"}
                            </Text>
                          </View>
                        </View>

                        {gal.caption ? (
                          <Text style={s.galleryCaption} numberOfLines={2}>
                            {gal.caption}
                          </Text>
                        ) : null}

                        {photoCount === 1 && gal.photos[0]?.url ? (
                          <Image
                            source={{ uri: gal.photos[0].url }}
                            style={s.gallerySingleImg}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                          />
                        ) : photoCount > 1 ? (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={s.galleryStripContent}
                          >
                            {gal.photos.map((photo) =>
                              photo.url ? (
                                <Image
                                  key={photo.id}
                                  source={{ uri: photo.url }}
                                  style={s.galleryStripImg}
                                  contentFit="cover"
                                  cachePolicy="memory-disk"
                                />
                              ) : null,
                            )}
                          </ScrollView>
                        ) : null}

                        <View style={s.galleryFooter}>
                          <Text style={s.galleryFooterText}>Open trip gallery</Text>
                          <ChevronRight
                            size={14}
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
          ) : null}

          {/* Traveller Reviews Section */}
          {showReviews ? (
            <View style={s.sectionBlock}>
              <View style={s.sectionHead}>
                <View style={s.sectionHeadLeft}>
                  <MessageSquareText
                    size={15}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                  <Text style={s.sectionTitle}>Traveller Reviews</Text>
                </View>
              </View>

              {reviews.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyText}>
                    Reviews appear after travellers complete a Yatra with this organiser.
                  </Text>
                </View>
              ) : (
                <View style={s.cardsList}>
                  {reviews.map((rev) => {
                    const revDate = formatShortDate(rev.created_at);
                    return (
                      <View key={rev.id} style={s.reviewCard}>
                        <View style={s.reviewTopRow}>
                          <View style={s.starsRow}>
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                size={12.5}
                                strokeWidth={1.8}
                                color={
                                  idx < rev.rating
                                    ? homeTheme.colors.PRIMARY_PURPLE
                                    : homeTheme.colors.BORDER
                                }
                                fill={
                                  idx < rev.rating ? homeTheme.colors.PRIMARY_PURPLE : "transparent"
                                }
                              />
                            ))}
                            <Text style={s.reviewScore}>{rev.rating}.0</Text>
                          </View>
                          {revDate ? <Text style={s.reviewDate}>{revDate}</Text> : null}
                        </View>
                        {rev.body ? <Text style={s.reviewBody}>{rev.body}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scrollContent: {
    flexGrow: 1,
  },

  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 8,
  },
  loadingIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    textAlign: "center",
  },
  stateSub: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  backBtnFallback: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  backBtnFallbackText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  heroWrap: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  profileCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 13,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  profileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  logoFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoInitials: {
    fontSize: 20,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  identityCol: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  orgName: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    flexShrink: 1,
  },
  businessName: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  cityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 1,
  },
  cityText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flex: 1,
  },

  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    paddingVertical: 10,
  },
  metricBox: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  metricValRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metricValue: {
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  metricLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: homeTheme.colors.BORDER,
  },

  desc: {
    fontSize: 12.5,
    lineHeight: 18.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  socialRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  socialBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  socialBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  tabWrap: {
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  segmentedBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  segmentText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  segmentTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  sectionsBody: {
    paddingHorizontal: 18,
    gap: 18,
  },
  sectionBlock: {
    gap: 9,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionHeadLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sectionTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    letterSpacing: -0.2,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  seeAllText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  cardsList: {
    gap: 10,
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  galleryCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 9,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  galleryCardHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  galleryTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  galleryDate: {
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
    borderRadius: 9,
  },
  photoCountText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  galleryCaption: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  gallerySingleImg: {
    width: "100%",
    aspectRatio: 16 / 8.5,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  galleryStripContent: {
    gap: 8,
  },
  galleryStripImg: {
    width: 180,
    height: 120,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  galleryFooter: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  galleryFooterText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  reviewCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 6,
  },
  reviewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  reviewScore: {
    marginLeft: 4,
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  reviewDate: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  reviewBody: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
});
