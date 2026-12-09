import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { ChevronRight, Star, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import { DESTINATION_IMAGE_ASSETS } from "@/src/features/home/destinationAssets";
import { DestinationSection } from "@/src/features/home/DestinationSection";
import { FeaturedYatrasSection } from "@/src/features/home/FeaturedYatrasSection";
import {
  buildPopularDestinations,
  resolveDestinationImageKey,
  type DestinationRecord,
  type HomeDestinationItem,
  type HomeYatraCardItem,
} from "@/src/features/home/homeDataHelpers";
import { HomeHeroSection } from "@/src/features/home/HomeHeroSection";
import { HomeQuickActions } from "@/src/features/home/HomeQuickActions";
import { HomeSearchBar } from "@/src/features/home/HomeSearchBar";
import {
  OrganiserPostsSection,
  type HomeOrganiserPostItem,
  type HomeOrganiserPostPhoto,
} from "@/src/features/home/OrganiserPostsSection";
import { PopularOrganisersSection } from "@/src/features/home/PopularOrganisersSection";
import { getTravellerBottomClearance } from "@/src/features/home/TravellerBottomNavigation";
import {
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { mediaUrl, resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type OrganiserDiscoveryRow = {
  id: string;
  organiser_name: string;
  logo_path: string | null;
  verification_status: string;
  is_featured: boolean;
  average_rating: number | string | null;
  review_count: number;
  completed_yatras_count: number;
};

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Traveller Home screen matching JainVerse's calm photography-led layout with
 * a fixed scroll-responsive navbar and floating capsule bottom navigation.
 */
export function TravellerHomeScreen() {
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const homeCityId = profile?.homeCityId ?? null;
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [homeCityName, setHomeCityName] = useState<string | null>(null);
  const [cityYatras, setCityYatras] = useState<HomeYatraCardItem[]>([]);
  const [cityYatrasLoading, setCityYatrasLoading] = useState(false);
  const [cityYatrasError, setCityYatrasError] = useState<string | null>(null);

  const [destinations, setDestinations] = useState<DestinationRecord[]>([]);
  const [organisers, setOrganisers] = useState<OrganiserDiscoveryRow[]>([]);
  const [organisersLoading, setOrganisersLoading] = useState(false);

  const [organiserPosts, setOrganiserPosts] = useState<HomeOrganiserPostItem[]>([]);
  const [organiserPostsLoading, setOrganiserPostsLoading] = useState(true);
  const [organiserPostsError, setOrganiserPostsError] = useState<string | null>(null);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [sheetMode, setSheetMode] = useState<"destinations" | "organisers" | null>(null);

  const loadDestinations = useCallback(async () => {
    const { data } = await supabase
      .from("destinations")
      .select("id, name, is_popular")
      .eq("is_active", true)
      .order("is_popular", { ascending: false })
      .order("name");

    if (data) {
      setDestinations(data as DestinationRecord[]);
    }
  }, []);

  const loadOrganisers = useCallback(async () => {
    setOrganisersLoading(true);
    try {
      const data = await rpc<OrganiserDiscoveryRow[]>("list_popular_organisers", { p_limit: 20 });
      setOrganisers(data ?? []);
    } catch {
      setOrganisers([]);
    } finally {
      setOrganisersLoading(false);
    }
  }, []);

  const loadOrganiserPosts = useCallback(async () => {
    setOrganiserPostsLoading(true);
    setOrganiserPostsError(null);
    try {
      const { data: galleries, error: galError } = await supabase
        .from("organiser_yatra_galleries")
        .select("id, yatra_id, organiser_id, caption, published_at")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(8);

      if (galError) {
        setOrganiserPostsError(galError.message);
        setOrganiserPosts([]);
        return;
      }

      const rawGals = (galleries ?? []) as {
        id: string;
        yatra_id: string;
        organiser_id: string;
        caption: string | null;
        published_at: string | null;
      }[];

      if (rawGals.length === 0) {
        setOrganiserPosts([]);
        return;
      }

      const galIds = rawGals.map((g) => g.id);
      const yatraIds = Array.from(new Set(rawGals.map((g) => g.yatra_id)));
      const organiserIds = Array.from(new Set(rawGals.map((g) => g.organiser_id)));

      const [photosRes, yatrasRes, orgsRes] = await Promise.all([
        supabase
          .from("organiser_yatra_photos")
          .select("id, gallery_id, storage_path, thumbnail_path, medium_path, caption, sort_order")
          .in("gallery_id", galIds)
          .order("sort_order", { ascending: true }),
        supabase.from("yatra_cards").select("id, name, destination_name").in("id", yatraIds),
        supabase
          .from("organisers")
          .select("id, organiser_name, logo_path, verification_status")
          .in("id", organiserIds),
      ]);

      const yatraMap = new Map(
        (yatrasRes.data ?? []).map((y) => [
          y.id as string,
          {
            name: (y.name as string | null) ?? "Completed Yatra",
            destinationName: (y.destination_name as string | null) ?? "",
          },
        ]),
      );

      const orgMap = new Map(
        (orgsRes.data ?? []).map((o) => [
          o.id as string,
          {
            organiserName: (o.organiser_name as string | null) ?? "Organiser",
            logoPath: (o.logo_path as string | null) ?? null,
            isVerified: o.verification_status === "verified",
          },
        ]),
      );

      const photosByGal = new Map<string, HomeOrganiserPostPhoto[]>();
      for (const row of photosRes.data ?? []) {
        const gid = row.gallery_id as string;
        const url =
          resolveVariantUrl(
            {
              storage_path: row.storage_path as string | null,
              thumbnail_path: row.thumbnail_path as string | null,
              medium_path: row.medium_path as string | null,
            },
            "medium",
          ) ?? mediaUrl((row.storage_path as string | null) ?? null);
        const list = photosByGal.get(gid) ?? [];
        list.push({
          id: row.id as string,
          url,
          caption: (row.caption as string | null) ?? null,
        });
        photosByGal.set(gid, list);
      }

      const assembled: HomeOrganiserPostItem[] = rawGals
        .map((gal) => {
          const yatraInfo = yatraMap.get(gal.yatra_id);
          const orgInfo = orgMap.get(gal.organiser_id);
          const photos = photosByGal.get(gal.id) ?? [];
          return {
            id: gal.id,
            yatraId: gal.yatra_id,
            yatraName: yatraInfo?.name ?? "Completed Yatra",
            destinationName: yatraInfo?.destinationName ?? "",
            organiserId: gal.organiser_id,
            organiserName: orgInfo?.organiserName ?? "Organiser",
            organiserLogoPath: orgInfo?.logoPath ?? null,
            isVerified: orgInfo?.isVerified ?? false,
            caption: gal.caption ?? null,
            publishedAt: gal.published_at ?? null,
            photos,
          };
        })
        .filter((item) => item.photos.length > 0);

      setOrganiserPosts(assembled);
    } catch (err) {
      setOrganiserPostsError(err instanceof Error ? err.message : "Could not load organiser posts.");
      setOrganiserPosts([]);
    } finally {
      setOrganiserPostsLoading(false);
    }
  }, []);

  const loadCityYatras = useCallback(async () => {
    if (!homeCityId) {
      setHomeCityName(null);
      setCityYatras([]);
      setCityYatrasError(null);
      setCityYatrasLoading(false);
      return;
    }

    setCityYatrasLoading(true);
    setCityYatrasError(null);
    const today = new Date().toISOString().slice(0, 10);

    const [cityRes, yatrasRes] = await Promise.all([
      supabase.from("cities").select("name").eq("id", homeCityId).maybeSingle(),
      supabase
        .from("yatra_cards")
        .select(
          "id, organiser_id, name, destination_name, starting_city_name, departure_date, return_date, package_price, cover_path, seats_remaining, status",
        )
        .eq("status", "published")
        .eq("starting_city_id", homeCityId)
        .gte("departure_date", today)
        .order("departure_date", { ascending: true })
        .limit(10),
    ]);

    const resolvedCityName = (cityRes.data as { name?: string } | null)?.name ?? null;
    setHomeCityName(resolvedCityName);

    if (yatrasRes.error) {
      setCityYatrasError(yatrasRes.error.message);
      setCityYatras([]);
    } else {
      setCityYatras((yatrasRes.data ?? []) as HomeYatraCardItem[]);
    }
    setCityYatrasLoading(false);
  }, [homeCityId]);

  const loadAll = useCallback(async () => {
    await Promise.all([
      refreshUnreadNotifications(),
      loadCityYatras(),
      loadDestinations(),
      loadOrganisers(),
      loadOrganiserPosts(),
    ]);
  }, [
    refreshUnreadNotifications,
    loadCityYatras,
    loadDestinations,
    loadOrganisers,
    loadOrganiserPosts,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function handleRefresh() {
    setRefreshing(true);
    setFailedImages({});
    await loadAll();
    setRefreshing(false);
  }

  const popularDestinations = useMemo(
    () => buildPopularDestinations(destinations),
    [destinations],
  );

  function openSearch(params?: { destinationId?: string | null; cityId?: string | null }) {
    if (params?.destinationId) {
      router.push({ pathname: "/user/search", params: { destinationId: params.destinationId } });
      return;
    }
    if (params?.cityId) {
      router.push({ pathname: "/user/search", params: { cityId: params.cityId } });
      return;
    }
    router.push("/user/search");
  }

  function handleSelectPopularDestination(dest: HomeDestinationItem) {
    if (dest.destinationId) {
      openSearch({ destinationId: dest.destinationId });
      return;
    }
    openSearch();
  }

  const bottomPadding = getTravellerBottomClearance(insets.bottom) + 22;

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={insets.top + 54}
          />
        }
      >
        <HomeHeroSection />

        <HomeSearchBar onPress={() => openSearch()} />

        {homeCityId && homeCityName ? (
          <FeaturedYatrasSection
            title={`Upcoming Yatras from ${homeCityName}`}
            emptyTitle={`No upcoming Yatras from ${homeCityName} yet`}
            emptyBody={`Published Yatras departing from ${homeCityName} will appear here when scheduled.`}
            yatras={cityYatras}
            loading={cityYatrasLoading}
            error={cityYatrasError}
            failedImages={failedImages}
            onImageError={(yatraId) =>
              setFailedImages((prev) => (prev[yatraId] ? prev : { ...prev, [yatraId]: true }))
            }
            onRetry={() => void loadCityYatras()}
            onViewAll={() => openSearch({ cityId: homeCityId })}
            onSelectYatra={(yatraId) =>
              router.push({ pathname: "/yatra/[id]", params: { id: yatraId } })
            }
          />
        ) : null}

        <OrganiserPostsSection
          posts={organiserPosts}
          loading={organiserPostsLoading}
          error={organiserPostsError}
          onRetry={() => void loadOrganiserPosts()}
          onSelectPost={(galleryId) =>
            router.push({ pathname: "/user/gallery/[galleryId]", params: { galleryId } })
          }
          onSelectOrganiser={(organiserId) =>
            router.push({ pathname: "/user/organiser/[id]", params: { id: organiserId } })
          }
        />

        <PopularOrganisersSection
          organisers={organisers}
          loading={organisersLoading}
          onViewAll={() => setSheetMode("organisers")}
          onSelectOrganiser={(organiserId) =>
            router.push({ pathname: "/user/organiser/[id]", params: { id: organiserId } })
          }
        />
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
      />

      {/* Destinations & Organisers Discovery Modal Sheets */}
      <Modal
        visible={sheetMode !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetMode(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSheetMode(null)}>
          <Pressable
            style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}
            onPress={() => undefined}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {sheetMode === "destinations" ? "Sacred Destinations" : "Trusted Organisers"}
              </Text>
              <Pressable onPress={() => setSheetMode(null)} hitSlop={8} style={styles.closeBtn}>
                <X size={20} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            </View>

            {sheetMode === "destinations" ? (
              <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                {destinations.length === 0 ? (
                  <Text style={styles.modalEmpty}>No destinations configured right now.</Text>
                ) : (
                  destinations.map((dest) => (
                    <Pressable
                      key={dest.id}
                      onPress={() => {
                        setSheetMode(null);
                        openSearch({ destinationId: dest.id });
                      }}
                      style={({ pressed }) => [styles.sheetRow, pressed && styles.rowPressed]}
                    >
                      <Image
                        source={DESTINATION_IMAGE_ASSETS[resolveDestinationImageKey(dest.name)]}
                        style={styles.destThumb}
                        contentFit="cover"
                      />
                      <View style={styles.sheetRowBody}>
                        <Text style={styles.sheetRowTitle}>{dest.name}</Text>
                        <Text style={styles.sheetRowSub}>
                          {dest.is_popular ? "Popular Tirth Destination" : "Explore published Yatras"}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                    </Pressable>
                  ))
                )}
              </ScrollView>
            ) : (
              <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                {organisersLoading ? (
                  <View style={styles.modalLoading}>
                    <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                ) : organisers.length === 0 ? (
                  <Text style={styles.modalEmpty}>No verified organisers available right now.</Text>
                ) : (
                  organisers.map((org) => {
                    const logoUri = mediaUrl(org.logo_path);
                    const hasReviews = org.review_count > 0;
                    const rating = Number(org.average_rating ?? 0);
                    return (
                      <Pressable
                        key={org.id}
                        onPress={() => {
                          setSheetMode(null);
                          router.push({ pathname: "/user/organiser/[id]", params: { id: org.id } });
                        }}
                        style={({ pressed }) => [styles.sheetRow, pressed && styles.rowPressed]}
                      >
                        <View style={styles.orgAvatar}>
                          {logoUri ? (
                            <Image source={{ uri: logoUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                          ) : (
                            <Text style={styles.orgInitials}>{initialsFor(org.organiser_name)}</Text>
                          )}
                        </View>
                        <View style={styles.sheetRowBody}>
                          <Text style={styles.sheetRowTitle} numberOfLines={1}>
                            {org.organiser_name}
                          </Text>
                          <View style={styles.orgMetaRow}>
                            {hasReviews ? (
                              <>
                                <Star size={12} fill="#D8AD48" color="#D8AD48" />
                                <Text style={styles.sheetRowSub}>
                                  {rating.toFixed(1)} ({org.review_count})
                                </Text>
                              </>
                            ) : (
                              <Text style={styles.sheetRowSub}>
                                {org.verification_status === "verified" ? "Verified Organiser" : "Active Organiser"}
                              </Text>
                            )}
                          </View>
                        </View>
                        <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            )}

            <Pressable
              onPress={() => {
                setSheetMode(null);
                openSearch();
              }}
              style={styles.modalSearchCta}
            >
              <Text style={styles.modalSearchCtaText}>Open full Yatra Search</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scrollContent: {
    flexGrow: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.36)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "76%",
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 15.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  closeBtn: {
    padding: 4,
  },
  modalList: {
    maxHeight: 360,
  },
  modalLoading: {
    paddingVertical: 28,
    alignItems: "center",
  },
  modalEmpty: {
    paddingVertical: 20,
    textAlign: "center",
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
  },
  rowPressed: {
    opacity: 0.78,
  },
  destThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  orgAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  orgInitials: {
    fontSize: 14,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  sheetRowBody: {
    flex: 1,
    gap: 2,
  },
  sheetRowTitle: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  sheetRowSub: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  orgMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  modalSearchCta: {
    marginTop: 14,
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSearchCtaText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
