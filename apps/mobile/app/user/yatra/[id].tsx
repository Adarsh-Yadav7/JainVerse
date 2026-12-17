import {
  computeEffectiveYatraStatus,
  formatFoodArrangementsSummary,
  istTodayIso,
} from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  BadgeCheck,
  BedDouble,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Info,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
  Users,
  Utensils,
  X,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatYatraDateRange } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { YatraDetailSkeleton } from "@/src/features/home/UserLoader";
import { ReviewSheetModal } from "@/src/features/reviews/ReviewSheetModal";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Yatra = Record<string, string | number | null> & { id: string; name: string };
type YatraDay = { day_number: number; title: string | null; details: string | null };
type Review = { id: string; rating: number; body: string | null; user_id?: string | null };

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function YatraMediaImage({
  path,
  height,
  width,
  borderRadius,
  fallbackLabel,
  onPress,
}: {
  path: string | null | undefined;
  height: number;
  width?: number;
  borderRadius: number;
  fallbackLabel?: string;
  onPress?: (resolvedUri: string) => void;
}) {
  const [uri, setUri] = useState<string | null>(() => mediaUrl(path));
  const [triedSigned, setTriedSigned] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUri(mediaUrl(path));
    setTriedSigned(false);
    setFailed(false);
  }, [path]);

  async function handleError() {
    if (!triedSigned && path) {
      setTriedSigned(true);
      const { data } = await supabase.storage.from("yatra-media").createSignedUrl(path, 3600);
      if (data?.signedUrl) {
        setUri(data.signedUrl);
        return;
      }
    }
    setFailed(true);
  }

  if (!path) {
    if (!fallbackLabel) return null;
    return (
      <View
        style={[
          s.coverFallback,
          { width: width ?? "100%", height, borderRadius },
        ]}
      >
        <Text style={s.coverFallbackTitle} numberOfLines={2}>
          {fallbackLabel}
        </Text>
        <Text style={s.coverFallbackSub}>Sacred Jain Yatra</Text>
      </View>
    );
  }

  if (failed || !uri) {
    if (!fallbackLabel) return null;
    return (
      <View
        style={[
          s.coverFallback,
          { width: width ?? "100%", height, borderRadius },
        ]}
      >
        <Text style={s.coverFallbackTitle} numberOfLines={2}>
          {fallbackLabel}
        </Text>
        <Text style={s.coverFallbackSub}>Cover photo unavailable</Text>
      </View>
    );
  }

  const imageEl = (
    <Image
      source={{ uri }}
      style={{
        width: width ?? "100%",
        height,
        borderRadius,
        backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
      }}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={180}
      onError={() => void handleError()}
    />
  );

  if (onPress) {
    return (
      <Pressable onPress={() => onPress(uri)} style={({ pressed }) => [pressed && { opacity: 0.94 }]}>
        {imageEl}
      </Pressable>
    );
  }

  return imageEl;
}

function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={s.sectionSub}>{subtitle}</Text> : null}
    </View>
  );
}

function LogisticsRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View style={s.logisticsRow}>
      <View style={s.logisticsIconBox}>{icon}</View>
      <View style={s.logisticsTextCol}>
        <Text style={s.logisticsLabel}>{label}</Text>
        <Text style={s.logisticsValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function YatraDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [yatra, setYatra] = useState<Yatra | null>(null);
  const [days, setDays] = useState<YatraDay[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [interestId, setInterestId] = useState<string | null>(null);
  const [interestStatus, setInterestStatus] = useState<string | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);

  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setInitialLoading(false);
      return;
    }

    await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: id }).catch(() => undefined);

    const [yatraRes, galleryRes, daysRes, reviewRes] = await Promise.all([
      supabase.from("yatra_cards").select("*").eq("id", id).maybeSingle(),
      supabase.from("yatra_images").select("storage_path").eq("yatra_id", id).order("sort_order"),
      supabase
        .from("yatra_days")
        .select("day_number, title, details")
        .eq("yatra_id", id)
        .order("day_number", { ascending: true }),
      supabase
        .from("reviews")
        .select("id, rating, body, user_id")
        .eq("yatra_id", id)
        .order("created_at", { ascending: false }),
    ]);

    setYatra((yatraRes.data as Yatra | null) ?? null);
    setImages((galleryRes.data ?? []).map((row) => row.storage_path as string));
    setDays((daysRes.data ?? []) as YatraDay[]);
    setReviews((reviewRes.data ?? []) as Review[]);

    if (profile) {
      const { data: mine } = await supabase
        .from("interest_requests")
        .select("id, status")
        .eq("yatra_id", id)
        .eq("user_id", profile.userId)
        .in("status", ["submitted", "approved", "waitlisted", "confirmed"])
        .maybeSingle();
      setInterestId((mine?.id as string | undefined) ?? null);
      setInterestStatus((mine?.status as string | undefined) ?? null);
    }

    setInitialLoading(false);
  }, [id, profile]);

  useEffect(() => {
    void load();
    if (!id) return;
    const channel = supabase
      .channel(`yatra-detail-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings", filter: `yatra_id=eq.${id}` },
        () => {
          void load();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "yatras", filter: `id=eq.${id}` },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, load]);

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

  async function interested() {
    setBusy(true);
    setError(null);
    setNeedsProfile(false);
    try {
      if (!profile?.profileComplete) {
        setNeedsProfile(true);
        setError(
          "Please complete your profile (including photo and occupation) before expressing interest.",
        );
        scrollRef.current?.scrollToEnd({ animated: true });
        return;
      }
      if (!acceptedTerms) {
        setError(
          "Please confirm that you have read the cancellation policy and approval terms above.",
        );
        scrollRef.current?.scrollToEnd({ animated: true });
        return;
      }
      const created = await rpc<string>("submit_interest", { p_yatra_id: id });
      setInterestId(created);
      setInterestStatus("submitted");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send your request.";
      if (msg.toLowerCase().includes("complete your profile") || msg.includes("PROFILE_INCOMPLETE")) {
        setNeedsProfile(true);
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  const navbarHeight = getTravellerNavbarHeight(insets.top);

  const metrics = useMemo(() => {
    if (!yatra) {
      return {
        durationDays: 1,
        confirmedCount: 0,
        totalSeats: 0,
        seatsRemaining: 0,
        fillPct: 0,
        rating: 0,
        reviewCount: 0,
        isVerified: false,
        canExpressInterest: false,
      };
    }

    const dep = String(yatra.departure_date ?? "");
    const ret = String(yatra.return_date ?? "");
    const durationDays =
      yatra.duration_days != null
        ? Math.max(Number(yatra.duration_days) + 1, 1)
        : dep && ret
          ? Math.max(
            Math.round((new Date(ret).getTime() - new Date(dep).getTime()) / 86400000) + 1,
            1,
          )
          : 1;

    const confirmedCount = Math.max(Number(yatra.confirmed_count ?? 0), 0);
    const totalSeats = Math.max(Number(yatra.total_seats ?? 0), 0);
    const seatsRemaining = Math.max(Number(yatra.seats_remaining ?? 0), 0);
    const fillPct = totalSeats > 0 ? Math.min(100, Math.round((confirmedCount / totalSeats) * 100)) : 0;
    const rating = Number(yatra.organiser_rating ?? 0);
    const reviewCount = Number(yatra.organiser_review_count ?? 0);
    const isVerified = yatra.verification_status === "verified";
    const effectiveStatus = computeEffectiveYatraStatus(
      String(yatra.status ?? ""),
      String(yatra.departure_date ?? ""),
      String(yatra.return_date ?? ""),
    );
    const canExpressInterest =
      !interestStatus &&
      effectiveStatus === "published" &&
      String(yatra.departure_date ?? "") > istTodayIso() &&
      seatsRemaining > 0;

    return {
      durationDays,
      confirmedCount,
      totalSeats,
      seatsRemaining,
      fillPct,
      rating,
      reviewCount,
      isVerified,
      effectiveStatus,
      canExpressInterest,
    };
  }, [yatra, interestStatus]);

  if (initialLoading) {
    return (
      <View style={s.root}>
        <TravellerHomeNavbar
          backdropOpacity={backdropOpacity}
          unreadCount={unreadNotificationsCount}
          showBack
        />
        <ScrollView
          style={s.scroll}
          contentContainerStyle={{ paddingTop: navbarHeight, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          <YatraDetailSkeleton />
        </ScrollView>
      </View>
    );
  }

  if (!yatra) {
    return (
      <View style={s.root}>
        <TravellerHomeNavbar
          backdropOpacity={backdropOpacity}
          unreadCount={unreadNotificationsCount}
          showBack
        />
        <View style={[s.loadingCenter, { paddingTop: navbarHeight }]}>
          <Text style={s.loadingTitle}>Yatra not found</Text>
          <Text style={s.loadingSub}>
            This Yatra may have been removed or is no longer available.
          </Text>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/user/home"))}
            style={s.backFallbackBtn}
          >
            <Text style={s.backFallbackText}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const orgName = String(yatra.organiser_name ?? "Organiser");
  const orgLogoUrl = mediaUrl((yatra.organiser_logo as string | null) ?? null);
  const priceNumber = Number(yatra.package_price ?? 0);
  const formattedPrice = Number.isFinite(priceNumber)
    ? `₹${priceNumber.toLocaleString("en-IN")}`
    : "—";
  const dateRangeLabel = formatYatraDateRange(
    String(yatra.departure_date ?? ""),
    String(yatra.return_date ?? ""),
  );
  const itineraryFallback = yatra.itinerary_text ? String(yatra.itinerary_text).trim() : "";
  const hasStructuredDays = days.length > 0;
  const stickyDockReservedHeight = 76 + Math.max(insets.bottom, 12);

  return (
    <View style={s.root}>
      <Animated.ScrollView
        ref={(node) => {
          scrollRef.current = node as unknown as ComponentRef<typeof ScrollView> | null;
        }}
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: stickyDockReservedHeight + 20 }]}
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
        {/* Top soft lavender backdrop blending cleanly into the navbar */}
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.heroTopWrap, { paddingTop: navbarHeight + 6 }]}
        >
          {/* Cover Image Card */}
          <View style={s.coverFrame}>
            <YatraMediaImage
              path={(yatra.cover_path as string | null) ?? null}
              height={212}
              borderRadius={18}
              fallbackLabel={String(yatra.destination_name ?? yatra.name)}
              onPress={(uri) => setLightboxUri(uri)}
            />

            {/* Top Floating Badges */}
            <View pointerEvents="none" style={s.coverTopOverlay}>
              <View />
              {metrics.reviewCount > 0 || metrics.rating > 0 ? (
                <View style={s.coverPill}>
                  <Star
                    size={11.5}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                    fill={homeTheme.colors.PRIMARY_PURPLE}
                  />
                  <Text style={s.coverPillText}>
                    {metrics.rating.toFixed(1)}
                    {metrics.reviewCount > 0 ? ` (${metrics.reviewCount})` : ""}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Bottom Route Pill */}
            <View pointerEvents="none" style={s.coverBottomOverlay}>
              <View style={s.routeOverlayPill}>
                <MapPin size={12.5} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.routeOverlayText} numberOfLines={1}>
                  {String(yatra.starting_city_name)} → {String(yatra.destination_name)}
                </Text>
              </View>
            </View>
          </View>

          {/* Gallery Thumbnails Strip */}
          {images.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.galleryRow}
              style={s.galleryStrip}
            >
              {images.map((path) => (
                <YatraMediaImage
                  key={path}
                  path={path}
                  width={108}
                  height={76}
                  borderRadius={12}
                  onPress={(uri) => setLightboxUri(uri)}
                />
              ))}
            </ScrollView>
          ) : null}
        </LinearGradient>

        <View style={s.bodyContainer}>
          {/* Header Title */}
          <View style={s.titleCard}>
            <Text style={s.yatraTitle}>{yatra.name}</Text>

            <View style={s.summaryDivider} />

            {/* Key Metrics Grid */}
            <View style={s.metaBlock}>
              <View style={s.metaRow}>
                <View style={s.metaIconCircle}>
                  <Calendar size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                </View>
                <View style={s.metaTextCol}>
                  <Text style={s.metaLabel}>Dates & Duration</Text>
                  <Text style={s.metaValue}>
                    {dateRangeLabel} · {metrics.durationDays}{" "}
                    {metrics.durationDays === 1 ? "Day" : "Days"}
                  </Text>
                </View>
              </View>

              <View style={s.metaRow}>
                <View style={s.metaIconCircle}>
                  <Users size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                </View>
                <View style={s.metaTextCol}>
                  <View style={s.seatHeadRow}>
                    <Text style={s.metaLabel}>Seat Availability</Text>
                    <Text
                      style={[
                        s.seatsLeftPill,
                        metrics.seatsRemaining <= 0 && s.seatsLeftPillEmpty,
                      ]}
                    >
                      {metrics.seatsRemaining} seats left
                    </Text>
                  </View>
                  <Text style={s.metaValue}>
                    {metrics.confirmedCount} of {metrics.totalSeats} seats confirmed
                  </Text>
                  <View style={s.progressTrack}>
                    <View style={[s.progressFill, { width: `${metrics.fillPct}%` }]} />
                  </View>
                </View>
              </View>

              {yatra.min_age || yatra.max_age ? (
                <View style={s.metaRow}>
                  <View style={s.metaIconCircle}>
                    <Info size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={s.metaTextCol}>
                    <Text style={s.metaLabel}>Age Guidance</Text>
                    <Text style={s.metaValue}>
                      {yatra.min_age ?? "Any"} - {yatra.max_age ?? "Any"} years
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>

          {/* About This Yatra */}
          {yatra.description ? (
            <View style={s.sectionBlock}>
              <SectionHeading title="About this Yatra" />
              <View style={s.card}>
                <Text style={s.paragraph}>{String(yatra.description)}</Text>
              </View>
            </View>
          ) : null}

          {/* Organiser Card */}
          <View style={s.sectionBlock}>
            <SectionHeading title="Organised by" />
            <Pressable
              onPress={() =>
                yatra.organiser_id &&
                router.push({
                  pathname: "/user/organiser/[id]",
                  params: { id: String(yatra.organiser_id) },
                })
              }
              style={({ pressed }) => [s.organiserCard, pressed && s.cardPressed]}
              accessibilityRole="button"
              accessibilityLabel={`View organiser ${orgName}`}
            >
              <View style={s.organiserTopRow}>
                <View style={s.orgAvatar}>
                  {orgLogoUrl ? (
                    <Image
                      source={{ uri: orgLogoUrl }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={s.orgInitials}>{initialsFor(orgName)}</Text>
                  )}
                </View>

                <View style={s.orgInfoCol}>
                  <View style={s.orgNameRow}>
                    <Text style={s.orgName} numberOfLines={1}>
                      {orgName}
                    </Text>
                    {metrics.isVerified ? (
                      <BadgeCheck
                        size={14}
                        strokeWidth={2.2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                      />
                    ) : null}
                  </View>

                  <View style={s.orgRatingRow}>
                    {metrics.rating > 0 || metrics.reviewCount > 0 ? (
                      <View style={s.orgRatingInline}>
                        <Star
                          size={11}
                          strokeWidth={2}
                          color={homeTheme.colors.PRIMARY_PURPLE}
                          fill={homeTheme.colors.PRIMARY_PURPLE}
                        />
                        <Text style={s.orgRatingText}>{metrics.rating.toFixed(1)}</Text>
                        <Text style={s.orgSubText}>
                          · {metrics.reviewCount}{" "}
                          {metrics.reviewCount === 1 ? "review" : "reviews"}
                        </Text>
                      </View>
                    ) : (
                      <Text style={s.orgSubText}>
                        {metrics.isVerified ? "Verified JainVerse Organiser" : "Active Organiser"}
                      </Text>
                    )}
                  </View>
                </View>

                <ChevronRight size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </View>

              {yatra.organiser_description ? (
                <Text style={s.orgDesc} numberOfLines={2}>
                  {String(yatra.organiser_description)}
                </Text>
              ) : null}
            </Pressable>
          </View>

          {/* Day-wise Itinerary */}
          <View style={s.sectionBlock}>
            <SectionHeading
              title="Day-by-Day Itinerary"
              subtitle={
                hasStructuredDays
                  ? `${days.length} ${days.length === 1 ? "day" : "days"} planned`
                  : undefined
              }
            />
            <View style={s.card}>
              {hasStructuredDays ? (
                <View style={s.timeline}>
                  {days.map((day, idx) => {
                    const isLast = idx === days.length - 1;
                    return (
                      <View key={`${day.day_number}-${idx}`} style={s.timelineItem}>
                        <View style={s.timelineRail}>
                          <View style={s.dayBadge}>
                            <Text style={s.dayBadgeText}>{day.day_number}</Text>
                          </View>
                          {!isLast ? <View style={s.timelineLine} /> : null}
                        </View>

                        <View style={[s.timelineContent, !isLast && s.timelineSpacing]}>
                          <Text style={s.dayTitle}>
                            {day.title?.trim() || `Day ${day.day_number}`}
                          </Text>
                          {day.details?.trim() ? (
                            <Text style={s.dayDetails}>{day.details.trim()}</Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : itineraryFallback ? (
                <Text style={s.paragraph}>{itineraryFallback}</Text>
              ) : yatra.itinerary_pdf_path ? null : (
                <Text style={s.mutedNote}>
                  The organiser has not added a day-wise plan yet.
                </Text>
              )}

              {yatra.itinerary_pdf_path ? (
                <Pressable
                  onPress={() => {
                    const pdfUrl = mediaUrl(String(yatra.itinerary_pdf_path));
                    if (!pdfUrl) {
                      setError("Could not open itinerary PDF link.");
                      return;
                    }
                    void Linking.openURL(pdfUrl).catch(() => {
                      setError("Could not open the itinerary PDF on this device.");
                    });
                  }}
                  style={({ pressed }) => [
                    s.pdfDownloadCard,
                    (hasStructuredDays || Boolean(itineraryFallback)) && s.pdfCardSpacer,
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Download itinerary PDF"
                >
                  <View style={s.pdfIconBox}>
                    <FileText size={18} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={s.pdfCardTitle}>Customised Itinerary (PDF)</Text>
                    <Text style={s.pdfCardSub}>
                      Tap to view or download full Yatra details
                    </Text>
                  </View>
                  <View style={s.pdfDownloadPill}>
                    <Download size={13} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.pdfDownloadText}>Download</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Travel, Stay & Food */}
          <View style={s.sectionBlock}>
            <SectionHeading title="Travel, Stay & Food" />
            <View style={s.card}>
              <View style={s.logisticsList}>
                <LogisticsRow
                  icon={<Bus size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />}
                  label="Transport"
                  value={String(yatra.transportation || "Not specified")}
                />
                <View style={s.rowHairline} />
                <LogisticsRow
                  icon={
                    <BedDouble size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  }
                  label="Stay"
                  value={String(yatra.accommodation || "Not specified")}
                />
                <View style={s.rowHairline} />
                <LogisticsRow
                  icon={
                    <Utensils size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  }
                  label="Food"
                  value={formatFoodArrangementsSummary(
                    Array.isArray(yatra.food_options) ? (yatra.food_options as string[]) : null,
                    typeof yatra.food_other_details === "string" ? yatra.food_other_details : null,
                    typeof yatra.food === "string" ? yatra.food : null,
                  )}
                />
              </View>
            </View>
          </View>

          {/* Inclusions & Exclusions */}
          {yatra.inclusions || yatra.exclusions ? (
            <View style={s.sectionBlock}>
              <SectionHeading title="What's Included & Excluded" />
              <View style={s.inclusionsStack}>
                {yatra.inclusions ? (
                  <View style={s.inclusionCard}>
                    <View style={s.inclusionHeader}>
                      <CheckCircle2
                        size={15}
                        strokeWidth={2.1}
                        color={homeTheme.colors.SUCCESS}
                      />
                      <Text style={s.inclusionTitle}>Included</Text>
                    </View>
                    <Text style={s.paragraph}>{String(yatra.inclusions)}</Text>
                  </View>
                ) : null}

                {yatra.exclusions ? (
                  <View style={s.inclusionCard}>
                    <View style={s.inclusionHeader}>
                      <XCircle
                        size={15}
                        strokeWidth={2.1}
                        color={homeTheme.colors.SECONDARY_TEXT}
                      />
                      <Text style={s.inclusionTitle}>Not Included</Text>
                    </View>
                    <Text style={s.paragraph}>{String(yatra.exclusions)}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Cancellation & Terms */}
          <View style={s.sectionBlock}>
            <SectionHeading title="Cancellation & Terms" />
            <View style={s.card}>
              <View style={s.policyHeader}>
                <View style={s.policyIconBox}>
                  <ShieldCheck
                    size={15}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                </View>
                <Text style={s.policyLabel}>Organiser Refund & Approval Policy</Text>
              </View>
              <Text style={s.paragraph}>
                {String(yatra.terms || "The organiser's refund policy applies.")}
              </Text>
            </View>
          </View>

          {/* Reviews */}
          <View style={s.sectionBlock}>
            <SectionHeading
              title="Traveller Reviews"
              subtitle={
                reviews.length > 0
                  ? `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`
                  : undefined
              }
            />
            {reviews.length === 0 ? (
              <View style={s.card}>
                <Text style={s.mutedNote}>Reviews open after the Yatra is completed.</Text>
              </View>
            ) : (
              <View style={s.reviewsList}>
                {reviews.map((review) => (
                  <View key={review.id} style={s.reviewCard}>
                    <View style={s.reviewStarsRow}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          size={12.5}
                          strokeWidth={1.8}
                          color={
                            i < review.rating
                              ? homeTheme.colors.PRIMARY_PURPLE
                              : homeTheme.colors.BORDER
                          }
                          fill={
                            i < review.rating ? homeTheme.colors.PRIMARY_PURPLE : "transparent"
                          }
                        />
                      ))}
                      <Text style={s.reviewScore}>{review.rating}.0</Text>
                    </View>
                    {review.body ? <Text style={s.paragraph}>{review.body}</Text> : null}
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Booking / Interest Status & Policy Acceptance */}
          <View style={s.sectionBlock}>
            {interestStatus ? (
              <View
                style={[
                  s.noticeCard,
                  interestStatus === "confirmed" && s.noticeCardSuccess,
                  interestStatus === "approved" && s.noticeCardHighlight,
                ]}
              >
                <View style={s.noticeHeader}>
                  {interestStatus === "confirmed" ? (
                    <CheckCircle2 size={16} strokeWidth={2.2} color={homeTheme.colors.SUCCESS} />
                  ) : (
                    <Clock size={16} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  )}
                  <Text
                    style={[
                      s.noticeTitle,
                      interestStatus === "confirmed" && { color: homeTheme.colors.SUCCESS },
                    ]}
                  >
                    Request status: {interestStatus.replace(/_/g, " ")}
                  </Text>
                </View>
                {interestStatus === "approved" ? (
                  <Text style={s.noticeBody}>
                    Your request is approved! Tap Pay & Confirm Seat below to complete payment and upload your payment screenshot.
                  </Text>
                ) : interestStatus === "submitted" ? (
                  <Text style={s.noticeBody}>
                    The organiser will review your profile and notify you when approved for payment.
                  </Text>
                ) : interestStatus === "confirmed" ? (
                  <Text style={s.noticeBody}>
                    Your seat is confirmed! Open the group chat to connect with co-travellers and
                    get trip updates.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {metrics.canExpressInterest ? (
              <Pressable
                onPress={() => {
                  setAcceptedTerms((prev) => !prev);
                  if (error) setError(null);
                }}
                style={({ pressed }) => [
                  s.termsAcceptCard,
                  acceptedTerms && s.termsAcceptCardActive,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
              >
                <View style={[s.checkbox, acceptedTerms && s.checkboxActive]}>
                  {acceptedTerms ? (
                    <Check size={12.5} strokeWidth={3} color={homeTheme.colors.WHITE} />
                  ) : null}
                </View>
                <Text style={s.termsAcceptText}>
                  I accept the Yatra cancellation policy and understand organiser approval does not
                  reserve a seat until payment is confirmed.
                </Text>
              </Pressable>
            ) : null}

            {!interestStatus &&
              (metrics.effectiveStatus !== "published" || metrics.seatsRemaining <= 0) ? (
              <View style={s.noticeCard}>
                <View style={s.noticeHeader}>
                  <AlertCircle
                    size={16}
                    strokeWidth={2}
                    color={homeTheme.colors.SECONDARY_TEXT}
                  />
                  <Text style={s.noticeTitle}>
                    {metrics.effectiveStatus === "ongoing"
                      ? "Yatra In Progress"
                      : "Registration Unavailable"}
                  </Text>
                </View>
                <Text style={s.noticeBody}>
                  {metrics.effectiveStatus === "ongoing"
                    ? "This Yatra is currently ongoing. New interest requests are closed."
                    : "Registration is closed or all seats are filled for this Yatra."}
                </Text>
              </View>
            ) : null}

            {error ? (
              <View style={s.errorBanner}>
                <AlertCircle size={15} strokeWidth={2.2} color="#B42318" />
                <Text style={s.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            {needsProfile ? (
              <Pressable
                onPress={() => router.push("/user/edit-profile")}
                style={({ pressed }) => [s.profileCtaBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={s.profileCtaText}>Complete profile now</Text>
                <ChevronRight size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </Animated.ScrollView>

      {/* Fixed Shared Top Navbar */}
      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />

      {/* Sticky Bottom Action Bar */}
      <View
        style={[
          s.bottomDock,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={s.dockPriceCol}>
          <Text style={s.dockPriceValue}>{formattedPrice}</Text>
          <Text style={s.dockPriceSub}>per person</Text>
        </View>

        <View style={s.dockActionCol}>
          {metrics.canExpressInterest ? (
            <Pressable
              disabled={busy}
              onPress={() => void interested()}
              style={({ pressed }) => [
                s.dockPrimaryBtn,
                busy && { opacity: 0.65 },
                pressed && !busy && { opacity: 0.9 },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
              ) : (
                <Text style={s.dockPrimaryText}>I'm interested</Text>
              )}
            </Pressable>
          ) : interestStatus === "approved" && interestId ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/user/booking-review/[interestId]",
                  params: { interestId },
                })
              }
              style={({ pressed }) => [s.dockPrimaryBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={s.dockPrimaryText}>Pay & Confirm Seat</Text>
            </Pressable>
          ) : interestStatus === "confirmed" ? (
            <Pressable
              onPress={() => router.push("/user/chats")}
              style={({ pressed }) => [s.dockSecondaryBtn, pressed && { opacity: 0.88 }]}
            >
              <MessageSquare
                size={15}
                strokeWidth={2.2}
                color={homeTheme.colors.PRIMARY_PURPLE}
              />
              <Text style={s.dockSecondaryText}>Open trip chat</Text>
            </Pressable>
          ) : metrics.effectiveStatus === "completed" ? (
            <Pressable
              onPress={() => setReviewSheetOpen(true)}
              style={({ pressed }) => [s.dockSecondaryBtn, pressed && { opacity: 0.88 }]}
            >
              <Star size={15} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.dockSecondaryText}>
                {reviews.some((r) => r.user_id && r.user_id === profile?.userId)
                  ? "Edit review"
                  : "Write a review"}
              </Text>
            </Pressable>
          ) : interestStatus ? (
            <View style={s.dockStatusPill}>
              <Clock size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.dockStatusText}>
                {interestStatus.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
              </Text>
            </View>
          ) : (
            <View style={s.dockDisabledBtn}>
              <Text style={s.dockDisabledText}>Registration Closed</Text>
            </View>
          )}
        </View>
      </View>

      {/* Photo Lightbox Modal */}
      <Modal
        visible={lightboxUri !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxUri(null)}
      >
        <View style={s.lightboxBackdrop}>
          <Pressable
            onPress={() => setLightboxUri(null)}
            style={[s.lightboxCloseBtn, { top: Math.max(insets.top, 16) + 8 }]}
            hitSlop={10}
          >
            <X size={20} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
          </Pressable>
          {lightboxUri ? (
            <Image source={{ uri: lightboxUri }} style={s.lightboxImage} contentFit="contain" />
          ) : null}
        </View>
      </Modal>

      <ReviewSheetModal
        visible={reviewSheetOpen}
        yatraId={id ?? null}
        yatraName={yatra.name}
        organiserName={yatra.organiser_name ? String(yatra.organiser_name) : null}
        initialRating={
          reviews.find((r) => r.user_id && r.user_id === profile?.userId)?.rating ?? 5
        }
        initialBody={
          reviews.find((r) => r.user_id && r.user_id === profile?.userId)?.body ?? ""
        }
        isEditing={Boolean(
          reviews.find((r) => r.user_id && r.user_id === profile?.userId),
        )}
        onClose={() => setReviewSheetOpen(false)}
        onSubmitted={load}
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

  loadingCenter: {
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
  loadingTitle: {
    fontSize: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    textAlign: "center",
  },
  loadingSub: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  backFallbackBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  backFallbackText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  heroTopWrap: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  coverFrame: {
    position: "relative",
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  coverFallback: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    gap: 4,
  },
  coverFallbackTitle: {
    fontSize: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    textAlign: "center",
  },
  coverFallbackSub: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  coverTopOverlay: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  coverPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
  },
  coverPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  coverBottomOverlay: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
  },
  routeOverlayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    maxWidth: "100%",
  },
  routeOverlayText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    flexShrink: 1,
  },

  galleryStrip: {
    marginTop: 10,
  },
  galleryRow: {
    gap: 8,
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 16,
  },

  titleCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  titleHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  yatraTitle: {
    flex: 1,
    fontSize: 18,
    lineHeight: 24,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  statusTag: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusTagMuted: {
    backgroundColor: "#F3F2F5",
  },
  statusTagDanger: {
    backgroundColor: "#FEF3F2",
  },
  statusTagText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  statusTagTextMuted: {
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statusTagTextDanger: {
    color: "#B42318",
  },
  summaryDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
  },
  metaBlock: {
    gap: 12,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  metaIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  metaTextCol: {
    flex: 1,
    gap: 2,
  },
  metaLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metaValue: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  seatHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  seatsLeftPill: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SUCCESS,
  },
  seatsLeftPillEmpty: {
    color: "#B42318",
  },
  progressTrack: {
    marginTop: 4,
    height: 5,
    borderRadius: 3,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },

  sectionBlock: {
    gap: 8,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.93,
  },
  paragraph: {
    fontSize: 12.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  mutedNote: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  organiserCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 8,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  organiserTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  orgAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  orgInitials: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  orgInfoCol: {
    flex: 1,
    gap: 2,
  },
  orgNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  orgName: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    flexShrink: 1,
  },
  orgRatingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  orgRatingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  orgRatingText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  orgSubText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  orgDesc: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  timeline: {
    gap: 0,
  },
  pdfCardSpacer: {
    marginTop: 12,
  },
  pdfDownloadCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FAF8FE",
    borderWidth: 1,
    borderColor: "#E3D8F6",
  },
  pdfIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  pdfCardTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  pdfCardSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pdfDownloadPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  pdfDownloadText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  timelineItem: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
  },
  timelineRail: {
    width: 26,
    alignItems: "center",
  },
  dayBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  dayBadgeText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  timelineLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    marginVertical: 3,
  },
  timelineContent: {
    flex: 1,
    gap: 2,
    paddingTop: 2,
  },
  timelineSpacing: {
    paddingBottom: 14,
  },
  dayTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  dayDetails: {
    fontSize: 12,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  itineraryExtraNotes: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },

  logisticsList: {
    gap: 10,
  },
  logisticsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  logisticsIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  logisticsTextCol: {
    flex: 1,
    gap: 1,
  },
  logisticsLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  logisticsValue: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  rowHairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
  },

  inclusionsStack: {
    gap: 8,
  },
  inclusionCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 6,
  },
  inclusionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inclusionTitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  policyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  policyIconBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  policyLabel: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  reviewsList: {
    gap: 8,
  },
  reviewCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 6,
  },
  reviewStarsRow: {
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

  noticeCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 5,
  },
  noticeCardHighlight: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.32)",
  },
  noticeCardSuccess: {
    backgroundColor: "#ECFDF3",
    borderColor: "#A6F4C5",
  },
  noticeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  noticeTitle: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    textTransform: "capitalize",
  },
  noticeBody: {
    fontSize: 12,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  termsAcceptCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
  },
  termsAcceptCardActive: {
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  termsAcceptText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  profileCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  profileCtaText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  bottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: homeTheme.colors.WHITE,
    borderTopWidth: 1,
    borderTopColor: homeTheme.colors.BORDER,
    paddingHorizontal: 18,
    paddingTop: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  dockPriceCol: {
    justifyContent: "center",
  },
  dockPriceValue: {
    fontSize: 17,
    lineHeight: 21,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  dockPriceSub: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  dockActionCol: {
    flex: 1,
    maxWidth: 220,
  },
  dockPrimaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  dockPrimaryText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  dockSecondaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.25)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  dockSecondaryText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dockStatusPill: {
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  dockStatusText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dockDisabledBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "#F3F2F5",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  dockDisabledText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 12, 28, 0.94)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  lightboxCloseBtn: {
    position: "absolute",
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  lightboxImage: {
    width: "100%",
    height: "75%",
  },
});
