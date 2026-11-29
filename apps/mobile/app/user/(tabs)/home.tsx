import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BellIcon, CalendarIcon, PinIcon, StarBadgeIcon } from "@/src/components/Icons";
import { useSession } from "@/src/features/auth/SessionProvider";
import { HOME_BANNERS, type HomeBannerItem } from "@/src/features/home/banners";
import { mediaUrl, resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type CityRow = { id: string; name: string };

type HomeYatraRow = {
  id: string;
  organiser_id: string;
  name: string;
  destination_name: string;
  starting_city_id: string;
  starting_city_name: string;
  departure_date: string;
  return_date: string;
  duration_days: number;
  total_seats: number;
  confirmed_count: number;
  seats_remaining: number;
  package_price: number | string;
  cover_path: string | null;
  organiser_name: string;
  organiser_rating: number | string | null;
  organiser_review_count: number | null;
};

type HomePhotoRow = {
  photo_id: string;
  gallery_id: string;
  yatra_id: string;
  yatra_name: string;
  destination_name: string;
  organiser_id: string;
  organiser_name: string;
  storage_path: string;
  thumbnail_path: string | null;
  medium_path: string | null;
  caption: string | null;
};

type PopularOrganiserRow = {
  id: string;
  organiser_name: string;
  logo_path: string | null;
  verification_status: string;
  is_featured: boolean;
  average_rating: number | string | null;
  review_count: number;
  completed_yatras_count: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDateRange(dep: string, ret: string): string {
  const parse = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return { d: d || 1, m: MONTHS[(m || 1) - 1] ?? "", y: y || 2026 };
  };
  const a = parse(dep);
  const b = parse(ret);
  if (a.y === b.y) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function SkeletonBlock({ style }: { style: object }) {
  const opacity = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[styles.skeletonBase, style, { opacity }]} />;
}

export default function HomeScreen() {
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const { width: screenWidth } = useWindowDimensions();
  const bannerWidth = Math.max(screenWidth - 32, 280);

  const [cities, setCities] = useState<CityRow[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(profile?.homeCityId ?? null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const unreadCount = unreadNotificationsCount;
  const [bannerIndex, setBannerIndex] = useState(0);

  const [yatras, setYatras] = useState<HomeYatraRow[]>([]);
  const [yatrasLoading, setYatrasLoading] = useState(true);
  const [yatrasError, setYatrasError] = useState<string | null>(null);

  const [photos, setPhotos] = useState<HomePhotoRow[]>([]);
  const [photosLoading, setPhotosLoading] = useState(true);
  const [photosError, setPhotosError] = useState<string | null>(null);

  const [organisers, setOrganisers] = useState<PopularOrganiserRow[]>([]);
  const [organisersLoading, setOrganisersLoading] = useState(true);
  const [organisersError, setOrganisersError] = useState<string | null>(null);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!selectedCityId && profile?.homeCityId) {
      setSelectedCityId(profile.homeCityId);
    }
  }, [profile?.homeCityId, selectedCityId]);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) ?? null,
    [cities, selectedCityId],
  );

  const firstName = useMemo(() => {
    const first = (profile?.fullName ?? "").trim().split(/\s+/)[0];
    return first || "Traveller";
  }, [profile?.fullName]);

  const loadHeaderMeta = useCallback(async () => {
    const [citiesRes] = await Promise.all([
      supabase.from("cities").select("id, name").eq("is_active", true).order("name"),
      refreshUnreadNotifications(),
    ]);
    if (citiesRes.data) setCities(citiesRes.data as CityRow[]);
  }, [refreshUnreadNotifications]);

  const loadYatras = useCallback(async () => {
    setYatrasLoading(true);
    setYatrasError(null);
    const today = new Date().toISOString().slice(0, 10);
    let query = supabase
      .from("yatra_cards")
      .select(
        "id, organiser_id, name, destination_name, starting_city_id, starting_city_name, departure_date, return_date, duration_days, total_seats, confirmed_count, seats_remaining, package_price, cover_path, organiser_name, organiser_rating, organiser_review_count",
      )
      .eq("status", "published")
      .gte("departure_date", today);

    if (selectedCityId) {
      query = query.eq("starting_city_id", selectedCityId);
    }

    const { data, error } = await query.order("departure_date", { ascending: true }).limit(10);
    if (error) {
      setYatrasError(error.message);
      setYatras([]);
    } else {
      setYatras((data ?? []) as HomeYatraRow[]);
    }
    setYatrasLoading(false);
  }, [selectedCityId]);

  const loadPhotos = useCallback(async () => {
    setPhotosLoading(true);
    setPhotosError(null);
    try {
      const data = await rpc<HomePhotoRow[]>("list_home_yatra_photos", { p_limit: 12 });
      setPhotos(data ?? []);
    } catch (err) {
      setPhotosError(err instanceof Error ? err.message : "Could not load photos.");
      setPhotos([]);
    } finally {
      setPhotosLoading(false);
    }
  }, []);

  const loadOrganisers = useCallback(async () => {
    setOrganisersLoading(true);
    setOrganisersError(null);
    try {
      const data = await rpc<PopularOrganiserRow[]>("list_popular_organisers", { p_limit: 10 });
      setOrganisers(data ?? []);
    } catch (err) {
      setOrganisersError(err instanceof Error ? err.message : "Could not load organisers.");
      setOrganisers([]);
    } finally {
      setOrganisersLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadHeaderMeta(), loadYatras(), loadPhotos(), loadOrganisers()]);
  }, [loadHeaderMeta, loadYatras, loadPhotos, loadOrganisers]);

  useEffect(() => {
    void loadHeaderMeta();
  }, [loadHeaderMeta]);

  useEffect(() => {
    void loadYatras();
  }, [loadYatras]);

  useEffect(() => {
    void loadPhotos();
    void loadOrganisers();
  }, [loadPhotos, loadOrganisers]);

  useFocusEffect(
    useCallback(() => {
      void loadHeaderMeta();
    }, [loadHeaderMeta]),
  );

  async function onRefresh() {
    setRefreshing(true);
    setFailedImages({});
    await loadAll();
    setRefreshing(false);
  }

  function markImageFailed(key: string) {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }

  function handleBannerScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = event.nativeEvent.contentOffset.x;
    const idx = Math.round(x / bannerWidth);
    if (idx >= 0 && idx < HOME_BANNERS.length && idx !== bannerIndex) {
      setBannerIndex(idx);
    }
  }

  function openSearch(params?: { cityId?: string | null }) {
    if (params?.cityId) {
      router.push({ pathname: "/user/search", params: { cityId: params.cityId } });
      return;
    }
    router.push("/user/search");
  }

  function renderBannerItem({ item }: { item: HomeBannerItem }) {
    return (
      <Pressable
        onPress={() => openSearch()}
        style={[styles.bannerSlide, { width: bannerWidth }]}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.subtitle}`}
      >
        <Image source={item.image} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient
          colors={["rgba(24,10,41,0.84)", "rgba(24,10,41,0.48)", "rgba(24,10,41,0.14)"]}
          start={{ x: 0, y: 0.7 }}
          end={{ x: 1, y: 0.2 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.bannerContent}>
          <Text style={styles.bannerTitle}>{item.title}</Text>
          <Text style={styles.bannerSubtitle} numberOfLines={2}>
            {item.subtitle}
          </Text>
          <View style={styles.bannerCtaPill}>
            <Text style={styles.bannerCtaText}>{item.cta}</Text>
          </View>
        </View>
      </Pressable>
    );
  }

  const upcomingTitle = activeCity ? `Upcoming Yatras from ${activeCity.name}` : "Upcoming Yatras";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.purple} />
        }
      >
        {/* ============================================================ */}
        {/* SECTION 1: GREETING HEADER                                   */}
        {/* ============================================================ */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.greeting} numberOfLines={1}>
              Namaste, {firstName} 👋
            </Text>
            <Pressable
              onPress={() => setCityPickerOpen(true)}
              style={styles.cityTrigger}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Change home city"
            >
              <PinIcon color={colors.purple} size={14} />
              <Text style={styles.cityLabel} numberOfLines={1}>
                {activeCity?.name ?? "Select city"}
              </Text>
              <Text style={styles.cityChevron}>▾</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => router.push("/user/notifications")}
            style={styles.bellButton}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Open notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
          >
            <BellIcon color={colors.ink} size={20} />
            {unreadCount > 0 ? (
              <View style={styles.unreadDot}>
                <Text style={styles.unreadDotText}>
                  {unreadCount > 99 ? "99+" : unreadCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* ============================================================ */}
        {/* SECTION 2: EXPLORE JAIN YATRAS BANNER CAROUSEL               */}
        {/* ============================================================ */}
        <View style={styles.bannerSection}>
          <View style={styles.bannerFrame}>
            <FlatList
              data={HOME_BANNERS}
              keyExtractor={(item) => item.id}
              renderItem={renderBannerItem}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleBannerScroll}
              bounces={false}
              decelerationRate="fast"
            />
          </View>
          <View style={styles.dotsRow}>
            {HOME_BANNERS.map((b, idx) => (
              <View
                key={b.id}
                style={[styles.dot, idx === bannerIndex ? styles.dotActive : styles.dotInactive]}
              />
            ))}
          </View>
        </View>

        {/* ============================================================ */}
        {/* SECTION 3: UPCOMING YATRAS FROM USER'S CITY                  */}
        {/* ============================================================ */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {upcomingTitle}
            </Text>
            <Pressable onPress={() => openSearch({ cityId: selectedCityId })} hitSlop={8}>
              <Text style={styles.viewAll}>View All →</Text>
            </Pressable>
          </View>

          {yatrasLoading ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {[0, 1].map((idx) => (
                <View key={idx} style={styles.yatraCard}>
                  <SkeletonBlock style={{ height: 126, width: "100%", borderRadius: 0 }} />
                  <View style={styles.yatraBody}>
                    <SkeletonBlock style={{ height: 16, width: "75%" }} />
                    <SkeletonBlock style={{ height: 12, width: "50%" }} />
                    <SkeletonBlock style={{ height: 12, width: "85%" }} />
                    <SkeletonBlock style={{ height: 12, width: "65%" }} />
                    <View style={styles.yatraFooter}>
                      <SkeletonBlock style={{ height: 16, width: 76 }} />
                      <SkeletonBlock style={{ height: 22, width: 78, borderRadius: 999 }} />
                    </View>
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : yatrasError ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Could not load upcoming Yatras</Text>
              <Text style={styles.emptyCopy}>{yatrasError}</Text>
              <Pressable onPress={() => void loadYatras()} style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Try Again</Text>
              </Pressable>
            </View>
          ) : yatras.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                No upcoming Yatras{activeCity ? ` from ${activeCity.name}` : ""}
              </Text>
              <Text style={styles.emptyCopy}>
                New published Yatras departing{activeCity ? ` from ${activeCity.name}` : ""} will appear here. You can still browse departures from any city.
              </Text>
              <Pressable onPress={() => openSearch()} style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Browse All Cities →</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={yatras}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              renderItem={({ item }) => {
                const coverUri = mediaUrl(item.cover_path);
                const coverFailed = !coverUri || failedImages[`yatra-${item.id}`];
                const reviewCount = Number(item.organiser_review_count ?? 0);
                const rating = Number(item.organiser_rating ?? 0);
                const durationDays = Math.max(Number(item.duration_days ?? 0) + 1, 1);
                const soldOut = item.seats_remaining <= 0;

                return (
                  <Pressable
                    onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: item.id } })}
                    style={({ pressed }) => [styles.yatraCard, pressed && styles.pressed]}
                  >
                    <View style={styles.yatraCoverWrap}>
                      {coverFailed ? (
                        <View style={styles.imageFallback}>
                          <Text style={styles.imageFallbackTitle}>{item.destination_name}</Text>
                          <Text style={styles.imageFallbackSub}>Cover image unavailable</Text>
                        </View>
                      ) : (
                        <Image
                          source={{ uri: coverUri }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={150}
                          onError={() => markImageFailed(`yatra-${item.id}`)}
                        />
                      )}

                      {reviewCount > 0 ? (
                        <View style={styles.ratingBadge}>
                          <StarBadgeIcon size={11} />
                          <Text style={styles.ratingValue}>{rating.toFixed(1)}</Text>
                          <Text style={styles.ratingCount}>({reviewCount})</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.yatraBody}>
                      <Text style={styles.yatraTitle} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.yatraOrganiser} numberOfLines={1}>
                        By {item.organiser_name}
                      </Text>

                      <View style={styles.metaList}>
                        <View style={styles.metaRow}>
                          <CalendarIcon color={colors.purple} size={13} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {formatDateRange(item.departure_date, item.return_date)}
                          </Text>
                          <Text style={styles.metaDot}>·</Text>
                          <Text style={styles.durationText}>{durationDays} Days</Text>
                        </View>

                        <View style={styles.metaRow}>
                          <PinIcon color={colors.purple} size={13} />
                          <Text style={styles.routeText} numberOfLines={1}>
                            {item.starting_city_name} → {item.destination_name}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.yatraFooter}>
                        <View style={styles.priceRow}>
                          <Text style={styles.priceValue}>
                            ₹{Number(item.package_price).toLocaleString("en-IN")}
                          </Text>
                          <Text style={styles.priceUnit}> / person</Text>
                        </View>

                        <View style={[styles.seatsPill, soldOut && styles.soldOutPill]}>
                          <View style={[styles.seatsDot, soldOut && styles.soldOutDot]} />
                          <Text style={[styles.seatsText, soldOut && styles.soldOutText]}>
                            {soldOut ? "Sold Out" : `${item.confirmed_count} / ${item.total_seats} Seats`}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </View>

        {/* ============================================================ */}
        {/* SECTION 4: EXPLORE YATRA PHOTOS                              */}
        {/* ============================================================ */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Explore Yatra Photos</Text>
            {photos.length > 0 ? (
              <Pressable
                onPress={() =>
                  router.push({ pathname: "/user/gallery/[galleryId]", params: { galleryId: photos[0].gallery_id } })
                }
                hitSlop={8}
              >
                <Text style={styles.viewAll}>View All Photos →</Text>
              </Pressable>
            ) : null}
          </View>

          {photosLoading ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {[0, 1, 2].map((idx) => (
                <SkeletonBlock key={idx} style={styles.photoTile} />
              ))}
            </ScrollView>
          ) : photosError ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Could not load Yatra photos</Text>
              <Text style={styles.emptyCopy}>{photosError}</Text>
              <Pressable onPress={() => void loadPhotos()} style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Try Again</Text>
              </Pressable>
            </View>
          ) : photos.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No Yatra photos uploaded yet</Text>
              <Text style={styles.emptyCopy}>
                Verified organisers share official pilgrimage photographs here after completing their Yatras.
              </Text>
            </View>
          ) : (
            <FlatList
              data={photos}
              keyExtractor={(item) => item.photo_id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              renderItem={({ item }) => {
                const thumbUrl = resolveVariantUrl(item, "thumbnail");
                const failed = !thumbUrl || failedImages[`photo-${item.photo_id}`];

                return (
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/user/gallery/[galleryId]", params: { galleryId: item.gallery_id } })
                    }
                    style={({ pressed }) => [styles.photoTile, pressed && styles.pressed]}
                  >
                    {failed ? (
                      <View style={styles.photoFallback}>
                        <Text style={styles.imageFallbackTitle}>{item.destination_name}</Text>
                        <Text style={styles.imageFallbackSub}>Photo unavailable</Text>
                      </View>
                    ) : (
                      <>
                        <Image
                          source={{ uri: thumbUrl }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={150}
                          onError={() => markImageFailed(`photo-${item.photo_id}`)}
                        />
                        <LinearGradient
                          colors={["transparent", "rgba(20,10,36,0.72)"]}
                          style={styles.photoScrim}
                        >
                          <Text style={styles.photoCaption} numberOfLines={1}>
                            {item.destination_name} · {item.organiser_name}
                          </Text>
                        </LinearGradient>
                      </>
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </View>

        {/* ============================================================ */}
        {/* SECTION 5: POPULAR ORGANISERS                                */}
        {/* ============================================================ */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Popular Organisers</Text>
            <Pressable onPress={() => openSearch()} hitSlop={8}>
              <Text style={styles.viewAll}>View All →</Text>
            </Pressable>
          </View>

          {organisersLoading ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {[0, 1, 2].map((idx) => (
                <View key={idx} style={styles.organiserCard}>
                  <SkeletonBlock style={{ width: 48, height: 48, borderRadius: 24 }} />
                  <SkeletonBlock style={{ width: 96, height: 14, marginTop: 10 }} />
                  <SkeletonBlock style={{ width: 82, height: 12, marginTop: 6 }} />
                </View>
              ))}
            </ScrollView>
          ) : organisersError ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Could not load organisers</Text>
              <Text style={styles.emptyCopy}>{organisersError}</Text>
              <Pressable onPress={() => void loadOrganisers()} style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Try Again</Text>
              </Pressable>
            </View>
          ) : organisers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No popular organiser data available</Text>
              <Text style={styles.emptyCopy}>
                Organisers appear here as verified groups complete Yatras and collect pilgrim reviews.
              </Text>
            </View>
          ) : (
            <FlatList
              data={organisers}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              renderItem={({ item }) => {
                const logoUrl = mediaUrl(item.logo_path);
                const logoFailed = !logoUrl || failedImages[`org-${item.id}`];
                const hasReviews = item.review_count > 0;
                const rating = Number(item.average_rating ?? 0);

                return (
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/user/organiser/[id]", params: { id: item.id } })
                    }
                    style={({ pressed }) => [styles.organiserCard, pressed && styles.pressed]}
                  >
                    <View style={styles.organiserAvatarWrap}>
                      {logoFailed ? (
                        <Text style={styles.organiserInitials}>{getInitials(item.organiser_name)}</Text>
                      ) : (
                        <Image
                          source={{ uri: logoUrl }}
                          style={styles.organiserAvatarImg}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          onError={() => markImageFailed(`org-${item.id}`)}
                        />
                      )}
                    </View>

                    <Text style={styles.organiserName} numberOfLines={2}>
                      {item.organiser_name}
                    </Text>

                    {hasReviews ? (
                      <View style={styles.organiserRatingRow}>
                        <StarBadgeIcon size={12} />
                        <Text style={styles.organiserRating}>{rating.toFixed(1)}</Text>
                        <Text style={styles.organiserReviews} numberOfLines={1}>
                          ({item.review_count} {item.review_count === 1 ? "review" : "reviews"})
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.organiserBadgeText}>
                        {item.verification_status === "verified" ? "Verified Organiser" : "Active Organiser"}
                      </Text>
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </ScrollView>

      {/* ============================================================ */}
      {/* CITY SWITCHER MODAL                                          */}
      {/* ============================================================ */}
      <Modal
        visible={cityPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCityPickerOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCityPickerOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Starting City</Text>
              <Pressable onPress={() => setCityPickerOpen(false)} hitSlop={8}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              <Pressable
                onPress={() => {
                  setSelectedCityId(null);
                  setCityPickerOpen(false);
                }}
                style={[styles.cityOption, selectedCityId === null && styles.cityOptionActive]}
              >
                <Text style={[styles.cityOptionText, selectedCityId === null && styles.cityOptionTextActive]}>
                  All Cities
                </Text>
                {selectedCityId === null ? <Text style={styles.citySelectedTag}>Selected</Text> : null}
              </Pressable>
              {cities.map((c) => {
                const selected = c.id === selectedCityId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setSelectedCityId(c.id);
                      setCityPickerOpen(false);
                    }}
                    style={[styles.cityOption, selected && styles.cityOptionActive]}
                  >
                    <Text style={[styles.cityOptionText, selected && styles.cityOptionTextActive]}>
                      {c.name}
                    </Text>
                    {selected ? <Text style={styles.citySelectedTag}>Selected</Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingBottom: 28 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },

  // Section 1: Header
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.bg,
  },
  headerLeft: { flex: 1, paddingRight: 12 },
  greeting: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: colors.ink,
  },
  cityTrigger: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingVertical: 2,
    paddingRight: 8,
  },
  cityLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.purpleDark,
  },
  cityChevron: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    position: "absolute",
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.purple,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDotText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 12,
  },

  // Section 2: Banner Carousel
  bannerSection: { paddingHorizontal: 16 },
  bannerFrame: {
    height: 182,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.purpleSoft,
  },
  bannerSlide: { height: 182, justifyContent: "flex-end" },
  bannerContent: { padding: 16, paddingRight: 36 },
  bannerTitle: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: "800",
    letterSpacing: 0.4,
    color: colors.white,
  },
  bannerSubtitle: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 17,
    color: "rgba(255,255,255,0.92)",
    maxWidth: 245,
  },
  bannerCtaPill: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  bannerCtaText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  dotsRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dot: { height: 6, borderRadius: 3 },
  dotActive: { width: 18, backgroundColor: colors.purple },
  dotInactive: { width: 6, backgroundColor: "#D8CFE3" },

  // Shared section headers & lists
  section: { marginTop: 22 },
  sectionHeader: {
    paddingHorizontal: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    letterSpacing: -0.2,
    color: colors.ink,
  },
  viewAll: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.purple,
  },
  horizontalList: { paddingHorizontal: 16, gap: 12 },

  // Section 3: Upcoming Yatra Cards
  yatraCard: {
    width: 274,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#E6DCF2",
    overflow: "hidden",
    shadowColor: "#21182B",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1,
  },
  yatraCoverWrap: {
    height: 126,
    width: "100%",
    backgroundColor: colors.purpleSoft,
  },
  ratingBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderWidth: 1,
    borderColor: colors.line,
  },
  ratingValue: { fontSize: 11.5, fontWeight: "700", color: colors.ink },
  ratingCount: { fontSize: 11, color: colors.muted },
  yatraBody: { padding: 12 },
  yatraTitle: { fontSize: 15.5, lineHeight: 20, fontWeight: "700", color: colors.ink },
  yatraOrganiser: { marginTop: 2, fontSize: 12, color: colors.muted },
  metaList: { marginTop: 10, gap: 5 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 12, color: colors.ink, flexShrink: 1 },
  metaDot: { fontSize: 12, color: colors.muted },
  durationText: { fontSize: 12, fontWeight: "600", color: colors.purpleDark },
  routeText: { fontSize: 12, fontWeight: "500", color: colors.ink, flex: 1 },
  yatraFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  priceRow: { flexDirection: "row", alignItems: "baseline" },
  priceValue: { fontSize: 16, fontWeight: "700", color: colors.purpleDark },
  priceUnit: { fontSize: 11.5, color: colors.muted, fontWeight: "500" },
  seatsPill: {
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

  // Section 4: Explore Yatra Photos
  photoTile: {
    width: 168,
    height: 130,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.purpleSoft,
  },
  photoScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 42,
    justifyContent: "flex-end",
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  photoCaption: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.96)",
  },

  // Section 5: Popular Organisers
  organiserCard: {
    width: 144,
    borderRadius: 16,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: "#E5D7F4",
    paddingHorizontal: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  organiserAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#E2D4F3",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  organiserAvatarImg: { width: 48, height: 48 },
  organiserInitials: { fontSize: 14, fontWeight: "700", color: colors.purpleDark },
  organiserName: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "center",
    minHeight: 34,
  },
  organiserRatingRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  organiserRating: { fontSize: 12, fontWeight: "700", color: colors.ink },
  organiserReviews: { fontSize: 11, color: colors.muted, flexShrink: 1 },
  organiserBadgeText: { marginTop: 4, fontSize: 11, fontWeight: "600", color: colors.purpleDark },

  // Fallbacks, Empty & Skeletons
  skeletonBase: { backgroundColor: colors.purpleSoft, borderRadius: 6 },
  imageFallback: {
    flex: 1,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  photoFallback: {
    flex: 1,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  imageFallbackTitle: { fontSize: 12.5, fontWeight: "700", color: colors.purpleDark, textAlign: "center" },
  imageFallbackSub: { marginTop: 2, fontSize: 10.5, color: colors.muted, textAlign: "center" },

  emptyCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bgSoft,
    padding: 18,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 14, fontWeight: "700", color: colors.ink, textAlign: "center" },
  emptyCopy: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
    textAlign: "center",
  },
  emptyButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.purple,
  },
  emptyButtonText: { fontSize: 12, fontWeight: "700", color: colors.white },

  // City Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(33,24,43,0.42)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    alignSelf: "center",
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  modalClose: { fontSize: 13, fontWeight: "600", color: colors.muted },
  cityOption: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cityOptionActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  cityOptionText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  cityOptionTextActive: { color: colors.purpleDark },
  citySelectedTag: { fontSize: 11.5, fontWeight: "700", color: colors.purple },
});
