import { formatPlaceDisplay } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  AlertCircle,
  AtSign,
  Calendar,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  MapPin,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StorageImage } from "@/src/components/StorageImage";
import { formatYatraDateRange, type YatraCardData } from "@/src/components/YatraCard";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { mediaUrl, resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Organiser = {
  id: string;
  organiser_name: string;
  description: string | null;
  logo_path: string | null;
  verification_status: string;
  instagram_url: string | null;
  website_url: string | null;
  public_city_id: string | null;
};

type GalleryPhoto = {
  id: string;
  gallery_id: string;
  storage_path: string | null;
  thumbnail_path: string | null;
  medium_path: string | null;
  large_path: string | null;
  caption: string | null;
};

type Gallery = {
  id: string;
  yatra_id: string;
  caption: string | null;
  published_at: string | null;
  yatra_name?: string;
  cover_thumb?: string | null;
  photos: GalleryPhoto[];
};

type Review = {
  id: string;
  user_id?: string | null;
  reviewer_name?: string;
  rating: number;
  body: string | null;
  created_at: string;
};

type Props = {
  organiserId: string | null | undefined;
  previewMode?: boolean;
  onBack?: () => void;
};

export function OrganiserPublicProfileView({ organiserId, previewMode = false, onBack }: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [org, setOrg] = useState<Organiser | null>(null);
  const [cityLabel, setCityLabel] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [upcoming, setUpcoming] = useState<YatraCardData[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [lightbox, setLightbox] = useState<{
    title: string;
    photos: GalleryPhoto[];
    index: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!organiserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const today = new Date().toISOString().slice(0, 10);
      const [orgRes, ratingVal, countVal, upcomingRes, galRes, revRes] = await Promise.all([
        supabase
          .from("organisers")
          .select(
            "id, organiser_name, description, logo_path, verification_status, instagram_url, website_url, public_city_id",
          )
          .eq("id", organiserId)
          .maybeSingle(),
        rpc<number>("organiser_rating", { p_organiser_id: organiserId }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: organiserId }).catch(() => 0),
        supabase
          .from("yatra_cards")
          .select("*")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .gte("departure_date", today)
          .order("departure_date")
          .limit(10),
        supabase
          .from("organiser_yatra_galleries")
          .select("id, yatra_id, caption, published_at")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(12),
        supabase
          .from("reviews")
          .select("id, user_id, rating, body, created_at")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (orgRes.error) throw orgRes.error;
      const orgData = (orgRes.data as Organiser | null) ?? null;
      setOrg(orgData);
      setRating(Number(ratingVal ?? 0));
      setReviewCount(Number(countVal ?? 0));
      setUpcoming((upcomingRes.data ?? []) as YatraCardData[]);

      const rawReviews = (revRes.data ?? []) as Review[];
      const uniqueIds = Array.from(
        new Set(rawReviews.map((r) => r.user_id).filter((uid): uid is string => Boolean(uid))),
      );
      const reviewerMap = new Map<string, string>();
      if (uniqueIds.length > 0) {
        await Promise.all(
          uniqueIds.map(async (uid) => {
            const { data } = await supabase.rpc("get_public_traveller_profile", {
              p_user_id: uid,
            });
            const pubName = (data as { full_name?: string | null } | null)?.full_name?.trim();
            reviewerMap.set(uid, pubName || "JainVerse Traveller");
          }),
        );
      }
      setReviews(
        rawReviews.map((r) => ({
          ...r,
          reviewer_name: (r.user_id && reviewerMap.get(r.user_id)) || "JainVerse Traveller",
        })),
      );

      if (orgData?.public_city_id) {
        const { data: city } = await supabase
          .from("cities")
          .select("name, state, country")
          .eq("id", orgData.public_city_id)
          .maybeSingle();
        if (city && (city as { name?: string }).name) {
          const c = city as { name: string; state?: string | null; country?: string | null };
          setCityLabel(
            c.state
              ? formatPlaceDisplay({ name: c.name, state: c.state, country: c.country || "India" })
              : c.name,
          );
        } else {
          setCityLabel(null);
        }
      } else {
        setCityLabel(null);
      }

      const rawGals = (galRes.data ?? []) as Omit<Gallery, "photos">[];
      if (rawGals.length > 0) {
        const galIds = rawGals.map((g) => g.id);
        const yatraIds = rawGals.map((g) => g.yatra_id);
        const [photosRes, yatrasRes] = await Promise.all([
          supabase
            .from("organiser_yatra_photos")
            .select("id, gallery_id, storage_path, thumbnail_path, medium_path, large_path, caption, sort_order")
            .in("gallery_id", galIds)
            .order("sort_order"),
          supabase.from("yatras").select("id, name").in("id", yatraIds),
        ]);
        const nameByYatra = new Map(
          (yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]),
        );
        const photosByGal = new Map<string, GalleryPhoto[]>();
        const firstPhotoByGal = new Map<string, string | null>();
        for (const row of photosRes.data ?? []) {
          const gid = row.gallery_id as string;
          const list = photosByGal.get(gid) ?? [];
          list.push({
            id: row.id as string,
            gallery_id: gid,
            storage_path: (row.storage_path as string | null) ?? null,
            thumbnail_path: (row.thumbnail_path as string | null) ?? null,
            medium_path: (row.medium_path as string | null) ?? null,
            large_path: (row.large_path as string | null) ?? null,
            caption: (row.caption as string | null) ?? null,
          });
          photosByGal.set(gid, list);

          if (!firstPhotoByGal.has(gid)) {
            firstPhotoByGal.set(
              gid,
              resolveVariantUrl(
                {
                  storage_path: row.storage_path as string | null,
                  thumbnail_path: row.thumbnail_path as string | null,
                  medium_path: row.medium_path as string | null,
                },
                "medium",
              ),
            );
          }
        }
        setGalleries(
          rawGals.map((g) => ({
            ...g,
            yatra_name: nameByYatra.get(g.yatra_id) ?? "Completed Yatra",
            cover_thumb: firstPhotoByGal.get(g.id) ?? null,
            photos: photosByGal.get(g.id) ?? [],
          })),
        );
      } else {
        setGalleries([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser profile.");
    } finally {
      setLoading(false);
    }
  }, [organiserId]);

  useEffect(() => {
    void load();
  }, [load]);

  function handleBack() {
    if (onBack) onBack();
    else router.back();
  }

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
        >
          {previewMode ? (
            <View style={styles.previewBanner}>
              <Eye size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <View style={{ flex: 1 }}>
                <Text style={styles.previewBannerTitle}>Read-only Public Preview</Text>
                <Text style={styles.previewBannerText}>
                  This is how travellers see your public organiser profile. Editing is disabled.
                </Text>
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading organiser profile...</Text>
            </View>
          ) : !org ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>Organiser not found</Text>
              <Text style={styles.stateSub}>This organiser profile is unavailable.</Text>
            </View>
          ) : (
            <View style={styles.profileCard}>
              <View style={styles.topRow}>
                <StorageImage
                  path={org.logo_path}
                  style={styles.logo}
                  contentFit="cover"
                  fallback={
                    <View style={[styles.logo, styles.logoFallback]}>
                      <Text style={styles.logoInitials}>
                        {org.organiser_name.slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                  }
                />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.orgName}>{org.organiser_name}</Text>

                  <View style={styles.badgesRow}>
                    {org.verification_status === "verified" ? (
                      <View style={styles.verifiedPill}>
                        <ShieldCheck size={13} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
                        <Text style={styles.verifiedText}>Verified Organiser</Text>
                      </View>
                    ) : null}
                    {reviewCount > 0 ? (
                      <View style={styles.ratingPill}>
                        <Star size={12} color="#D97706" fill="#F59E0B" strokeWidth={2} />
                        <Text style={styles.ratingText}>
                          {rating.toFixed(1)} ({reviewCount})
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {cityLabel ? (
                    <View style={styles.cityRow}>
                      <MapPin size={13} color={homeTheme.colors.SECONDARY_TEXT} strokeWidth={2} />
                      <Text style={styles.cityText}>{cityLabel}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {org.description ? <Text style={styles.desc}>{org.description}</Text> : null}

              {org.instagram_url || org.website_url ? (
                <View style={styles.linksBox}>
                  {org.instagram_url ? (
                    <Pressable
                      onPress={() => void Linking.openURL(org.instagram_url!)}
                      style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.75 }]}
                    >
                      <AtSign size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                      <Text style={styles.linkText} numberOfLines={1}>
                        {org.instagram_url}
                      </Text>
                      <ExternalLink size={14} color={homeTheme.colors.SECONDARY_TEXT} />
                    </Pressable>
                  ) : null}
                  {org.website_url ? (
                    <Pressable
                      onPress={() => void Linking.openURL(org.website_url!)}
                      style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.75 }]}
                    >
                      <Globe size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                      <Text style={styles.linkText} numberOfLines={1}>
                        {org.website_url}
                      </Text>
                      <ExternalLink size={14} color={homeTheme.colors.SECONDARY_TEXT} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          )}
        </LinearGradient>

        <View style={styles.body}>
          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {!loading && org ? (
            <>
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Upcoming Yatras</Text>
                {upcoming.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>No upcoming Yatras listed right now.</Text>
                  </View>
                ) : (
                  upcoming.map((item) => {
                    const coverUrl = mediaUrl(item.cover_path);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          router.push({ pathname: "/yatra/[id]", params: { id: item.id } })
                        }
                        style={({ pressed }) => [styles.yatraCard, pressed && { opacity: 0.92 }]}
                      >
                        {coverUrl ? (
                          <Image
                            source={{ uri: coverUrl }}
                            style={styles.yatraCover}
                            contentFit="cover"
                          />
                        ) : (
                          <View style={[styles.yatraCover, styles.yatraCoverFallback]}>
                            <ImageIcon
                              size={26}
                              color={homeTheme.colors.PRIMARY_PURPLE}
                              strokeWidth={1.6}
                            />
                          </View>
                        )}
                        <View style={styles.yatraBody}>
                          <Text style={styles.yatraTitle} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <View style={styles.yatraMetaRow}>
                            <MapPin size={13} color={homeTheme.colors.SECONDARY_TEXT} />
                            <Text style={styles.yatraMetaText} numberOfLines={1}>
                              {item.starting_city_name} → {item.destination_name}
                            </Text>
                          </View>
                          <View style={styles.yatraMetaRow}>
                            <Calendar size={13} color={homeTheme.colors.SECONDARY_TEXT} />
                            <Text style={styles.yatraMetaText}>
                              {formatYatraDateRange(item.departure_date, item.return_date)}
                            </Text>
                          </View>
                          <View style={styles.yatraFooter}>
                            <View style={styles.seatsChip}>
                              <Users size={12} color={homeTheme.colors.PRIMARY_PURPLE} />
                              <Text style={styles.seatsChipText}>
                                {item.seats_remaining} seats left
                              </Text>
                            </View>
                            <Text style={styles.priceText}>
                              ₹{Number(item.package_price).toLocaleString("en-IN")}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </View>

              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Yatra Photo Galleries</Text>
                {galleries.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>
                      No completed Yatra photo galleries published yet.
                    </Text>
                  </View>
                ) : (
                  galleries.map((gal) => (
                    <View key={gal.id} style={styles.galCard}>
                      <View style={styles.galHeader}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.galTitle}>{gal.yatra_name}</Text>
                          {gal.caption ? (
                            <Text style={styles.galCaption} numberOfLines={2}>
                              {gal.caption}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={styles.galMeta}>
                          {gal.photos.length} {gal.photos.length === 1 ? "photo" : "photos"}
                        </Text>
                      </View>

                      {gal.photos.length > 0 ? (
                        <ScrollView
                          horizontal
                          nestedScrollEnabled
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.galStripContent}
                        >
                          {gal.photos.map((photo, idx) => {
                            const thumbUri = resolveVariantUrl(photo, "medium");
                            if (!thumbUri) return null;
                            return (
                              <Pressable
                                key={photo.id}
                                onPress={() =>
                                  setLightbox({
                                    title: gal.yatra_name ?? "Yatra Photos",
                                    photos: gal.photos,
                                    index: idx,
                                  })
                                }
                                style={({ pressed }) => [pressed && { opacity: 0.9 }]}
                              >
                                <Image
                                  source={{ uri: thumbUri }}
                                  style={styles.galStripImg}
                                  contentFit="cover"
                                  cachePolicy="memory-disk"
                                />
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      ) : null}
                    </View>
                  ))
                )}
              </View>

              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Reviews</Text>
                {reviews.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>
                      Reviews appear after travellers complete a Yatra with this organiser.
                    </Text>
                  </View>
                ) : (
                  reviews.map((rev) => {
                    const reviewerName = rev.reviewer_name || "JainVerse Traveller";
                    const revInitials = reviewerName
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0] ?? "")
                      .join("")
                      .toUpperCase() || "JV";
                    return (
                      <View key={rev.id} style={styles.reviewCard}>
                        <View style={styles.reviewHeader}>
                          <View style={styles.reviewAuthorLeft}>
                            <View style={styles.reviewAvatar}>
                              <Text style={styles.reviewAvatarText}>{revInitials}</Text>
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.reviewerName} numberOfLines={1}>
                                {reviewerName}
                              </Text>
                              <Text style={styles.reviewDate}>{rev.created_at.slice(0, 10)}</Text>
                            </View>
                          </View>
                          <View style={styles.starsRow}>
                            {[1, 2, 3, 4, 5].map((idx) => (
                              <Star
                                key={idx}
                                size={13}
                                color={
                                  idx <= rev.rating
                                    ? homeTheme.colors.PRIMARY_PURPLE
                                    : "#D5CEDF"
                                }
                                fill={
                                  idx <= rev.rating
                                    ? homeTheme.colors.PRIMARY_PURPLE
                                    : "transparent"
                                }
                                strokeWidth={1.8}
                              />
                            ))}
                          </View>
                        </View>
                        {rev.body ? <Text style={styles.reviewBody}>{rev.body}</Text> : null}
                      </View>
                    );
                  })
                )}
              </View>
            </>
          ) : null}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack={Boolean(previewMode || onBack)}
        onPressBack={handleBack}
      />

      <Modal
        visible={Boolean(lightbox)}
        animationType="fade"
        transparent
        onRequestClose={() => setLightbox(null)}
      >
        <View style={styles.lightboxBackdrop}>
          <View style={[styles.lightboxTopBar, { top: Math.max(insets.top, 16) + 8 }]}>
            <View style={styles.lightboxMetaPill}>
              <Text style={styles.lightboxTitle} numberOfLines={1}>
                {lightbox?.title ?? "Yatra Photos"}
              </Text>
              {lightbox && lightbox.photos.length > 1 ? (
                <Text style={styles.lightboxCounter}>
                  {lightbox.index + 1} / {lightbox.photos.length}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => setLightbox(null)}
              hitSlop={10}
              style={styles.lightboxCloseBtn}
            >
              <X size={20} color={homeTheme.colors.WHITE} />
            </Pressable>
          </View>
          {lightbox ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: lightbox.index * screenWidth, y: 0 }}
              onMomentumScrollEnd={(e) => {
                const nextIdx = Math.max(
                  0,
                  Math.min(
                    Math.round(e.nativeEvent.contentOffset.x / screenWidth),
                    lightbox.photos.length - 1,
                  ),
                );
                if (nextIdx !== lightbox.index) {
                  setLightbox((prev) => (prev ? { ...prev, index: nextIdx } : prev));
                }
              }}
            >
              {lightbox.photos.map((photo) => {
                const uri =
                  resolveVariantUrl(photo, "large") ?? resolveVariantUrl(photo, "medium");
                if (!uri) return null;
                return (
                  <View key={photo.id} style={[styles.lightboxSlide, { width: screenWidth }]}>
                    <Image source={{ uri }} style={styles.lightboxImage} contentFit="contain" />
                    {photo.caption ? <Text style={styles.lightboxCaption}>{photo.caption}</Text> : null}
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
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
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 10,
  },
  previewBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: "#D8C8F6",
  },
  previewBannerTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  previewBannerText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 1,
  },
  profileCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  logoFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoInitials: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 19,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  orgName: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  verifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E8F7EF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  verifiedText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: homeTheme.colors.SUCCESS,
  },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEF7E6",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  ratingText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: "#B45309",
  },
  cityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cityText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  desc: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  linksBox: {
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#F2EFF6",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 3,
  },
  linkText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 16,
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
  sectionBlock: {
    gap: 9,
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emptyText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  yatraCover: {
    width: "100%",
    height: 140,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  yatraCoverFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  yatraBody: {
    padding: 13,
    gap: 5,
  },
  yatraTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    lineHeight: 19,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  yatraMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  yatraMetaText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F2EFF6",
  },
  seatsChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  seatsChipText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  priceText: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 13.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  galCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 10,
  },
  galHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  galStripContent: {
    gap: 8,
  },
  galStripImg: {
    width: 180,
    height: 122,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  galTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  galCaption: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  galMeta: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
    marginTop: 2,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 13, 28, 0.95)",
    justifyContent: "center",
  },
  lightboxTopBar: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  lightboxMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    maxWidth: "80%",
  },
  lightboxTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
    flexShrink: 1,
  },
  lightboxCounter: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: "rgba(255, 255, 255, 0.8)",
  },
  lightboxCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxSlide: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  lightboxImage: {
    width: "100%",
    height: "76%",
  },
  lightboxCaption: {
    paddingHorizontal: 20,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.WHITE,
    textAlign: "center",
  },
  reviewCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 8,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reviewAuthorLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  reviewAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewAvatarText: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  reviewerName: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  reviewDate: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  reviewBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: "85%",
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  modalTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 15,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  modalSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  modalPhotoWrap: {
    gap: 5,
  },
  modalPhoto: {
    width: "100%",
    height: 210,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  photoCaption: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
