import {
  ageYears,
  getSeedLegalDocument,
  isoToDdmmyyyy,
  occupationLabel,
  TRAVELLER_POLICY_LIST_KEYS,
} from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  FileText,
  Headphones,
  LogOut,
  MapPin,
  Pencil,
  Receipt,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DeleteAccountModal } from "@/src/components/DeleteAccountModal";
import { useSession } from "@/src/features/auth/SessionProvider";
import { initialsForName } from "@/src/features/chat/chatHelpers";
import { getTravellerBottomClearance } from "@/src/features/home/TravellerBottomNavigation";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { ProfilePageSkeleton } from "@/src/features/home/UserLoader";
import { openLegalDocumentScreen } from "@/src/features/legal/LegalComponents";
import { ReviewSheetModal } from "@/src/features/reviews/ReviewSheetModal";
import {
  ProfileReceiptCard,
  type ReceiptViewItem,
} from "@/src/features/profile/components/ProfileReceiptCard";
import {
  ProfileReviewCard,
  type ReviewViewItem,
} from "@/src/features/profile/components/ProfileReviewCard";
import { ProfileYatraCard } from "@/src/features/profile/components/ProfileYatraCard";
import {
  buildMyYatraItems,
  computeProfileCompletion,
  type MyYatraStatusFilter,
  type ProfileSectionTab,
  type RawBookingRow,
  type RawInterestRow,
  type RawPaymentRow,
  type RawReviewRow,
  type YatraLookupMeta,
} from "@/src/features/profile/profileHelpers";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

const YATRA_FILTER_CHIPS: { key: MyYatraStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "completed", label: "Completed" },
  { key: "interested", label: "Interested" },
  { key: "approved", label: "Approved" },
  { key: "confirmed", label: "Confirmed" },
  { key: "waitlisted", label: "Waitlisted" },
  { key: "cancelled", label: "Cancelled" },
];

type PublicSettings = {
  support_phone?: string;
  support_email?: string;
  support_whatsapp?: string;
  terms?: string;
  privacy?: string;
  cancellation_policy?: string;
};

function InfoRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[s.infoRow, isLast && s.infoRowLast]}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const {
    profile,
    legalStatus,
    signOut,
    refresh,
    unreadNotificationsCount,
    refreshUnreadNotifications,
  } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [activeTab, setActiveTab] = useState<ProfileSectionTab>("yatras");
  const [yatraFilter, setYatraFilter] = useState<MyYatraStatusFilter>("all");

  const [cityName, setCityName] = useState("");
  const [interests, setInterests] = useState<RawInterestRow[]>([]);
  const [bookings, setBookings] = useState<RawBookingRow[]>([]);
  const [payments, setPayments] = useState<RawPaymentRow[]>([]);
  const [reviews, setReviews] = useState<RawReviewRow[]>([]);
  const [yatraMap, setYatraMap] = useState<Map<string, YatraLookupMeta>>(new Map());
  const [organiserNames, setOrganiserNames] = useState<Map<string, string>>(new Map());
  const [settings, setSettings] = useState<PublicSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptViewItem | null>(null);
  const [policyModal, setPolicyModal] = useState<{ title: string; body: string } | null>(null);
  const [reviewModalTarget, setReviewModalTarget] = useState<{
    yatraId: string;
    yatraName?: string;
    organiserName?: string;
    initialRating?: number;
    initialBody?: string | null;
    isEditing?: boolean;
  } | null>(null);

  const [personalInfoOpen, setPersonalInfoOpen] = useState(false);
  const [personalInfoHeight, setPersonalInfoHeight] = useState(0);
  const infoChevronAnim = useRef(new Animated.Value(0)).current;
  const infoExpandAnim = useRef(new Animated.Value(0)).current;

  const togglePersonalInfo = useCallback(() => {
    setPersonalInfoOpen((prev) => {
      const next = !prev;
      const toValue = next ? 1 : 0;
      Animated.parallel([
        Animated.timing(infoChevronAnim, {
          toValue,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(infoExpandAnim, {
          toValue,
          duration: 260,
          easing: Easing.bezier(0.25, 0.1, 0.25, 1),
          useNativeDriver: false,
        }),
      ]).start();
      return next;
    });
  }, [infoChevronAnim, infoExpandAnim]);

  const infoChevronRotate = infoChevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  const infoAnimatedHeight = infoExpandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(personalInfoHeight, 1)],
  });

  const infoBodyOpacity = infoExpandAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.4, 1],
  });

  const load = useCallback(
    async (isRefresh = false) => {
      if (!profile?.userId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading((prev) => (interests.length === 0 && payments.length === 0 ? true : prev));
      setError(null);

      try {
        const [interestRes, bookingRes, paymentRes, reviewRes, cityRes, publicSettings] =
          await Promise.all([
            supabase
              .from("interest_requests")
              .select("id, yatra_id, status, rejection_reason, created_at")
              .eq("user_id", profile.userId)
              .order("created_at", { ascending: false }),
            supabase
              .from("bookings")
              .select("id, yatra_id, payment_id, status, created_at")
              .eq("user_id", profile.userId)
              .order("created_at", { ascending: false }),
            supabase
              .from("payments")
              .select(
                "id, interest_id, yatra_id, amount, method, status, provider, provider_payment_id, receipt_number, refund_requested, created_at",
              )
              .eq("user_id", profile.userId)
              .order("created_at", { ascending: false }),
            supabase
              .from("reviews")
              .select("id, yatra_id, organiser_id, rating, body, status, created_at")
              .eq("user_id", profile.userId)
              .order("created_at", { ascending: false }),
            profile.homeCityId
              ? supabase.from("cities").select("name").eq("id", profile.homeCityId).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            rpc<PublicSettings>("get_public_settings").catch(() => null),
          ]);

        if (interestRes.error) throw interestRes.error;
        if (bookingRes.error) throw bookingRes.error;
        if (paymentRes.error) throw paymentRes.error;
        if (reviewRes.error) throw reviewRes.error;

        const irList = (interestRes.data ?? []) as RawInterestRow[];
        const bList = (bookingRes.data ?? []) as RawBookingRow[];
        const pList = (paymentRes.data ?? []) as RawPaymentRow[];
        const rList = (reviewRes.data ?? []) as RawReviewRow[];

        setInterests(irList);
        setBookings(bList);
        setPayments(pList);
        setReviews(rList);
        setCityName((cityRes.data as { name?: string } | null)?.name ?? "");
        setSettings(publicSettings);

        const yatraIds = Array.from(
          new Set([
            ...irList.map((i) => i.yatra_id),
            ...bList.map((b) => b.yatra_id),
            ...pList.map((p) => p.yatra_id),
            ...rList.map((r) => r.yatra_id),
          ]),
        );

        const orgIds = Array.from(new Set(rList.map((r) => r.organiser_id)));

        const [cardsRes, orgsRes] = await Promise.all([
          yatraIds.length
            ? supabase
              .from("yatra_cards")
              .select(
                "id, name, departure_date, return_date, status, package_price, starting_city_name, destination_name, organiser_name",
              )
              .in("id", yatraIds)
            : Promise.resolve({ data: [] }),
          orgIds.length
            ? supabase.from("organisers").select("id, organiser_name").in("id", orgIds)
            : Promise.resolve({ data: [] }),
        ]);

        const nextYatraMap = new Map<string, YatraLookupMeta>();
        for (const row of (cardsRes.data ?? []) as YatraLookupMeta[]) {
          nextYatraMap.set(row.id, row);
        }
        setYatraMap(nextYatraMap);

        const nextOrgNames = new Map<string, string>();
        for (const row of (orgsRes.data ?? []) as { id: string; organiser_name: string }[]) {
          nextOrgNames.set(row.id, row.organiser_name);
        }
        setOrganiserNames(nextOrgNames);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load your profile.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.userId, profile?.homeCityId, interests.length, payments.length],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.all([load(), refreshUnreadNotifications()]);
    }, [load, refreshUnreadNotifications]),
  );

  async function toggleNotificationPref(kind: "discovery" | "booking" | "travel") {
    if (!profile || prefsBusy) return;
    setPrefsBusy(true);
    setError(null);
    try {
      const next = {
        discovery: kind === "discovery" ? !profile.notifyDiscovery : profile.notifyDiscovery,
        booking: kind === "booking" ? !profile.notifyBooking : profile.notifyBooking,
        travel: kind === "travel" ? !profile.notifyTravel : profile.notifyTravel,
      };
      await rpc("set_notification_prefs", {
        p_discovery: next.discovery,
        p_booking: next.booking,
        p_travel: next.travel,
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update preferences.");
    } finally {
      setPrefsBusy(false);
    }
  }

  async function handleLogout() {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await signOut();
      router.replace("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log out.");
      setLogoutBusy(false);
    }
  }

  const completion = useMemo(() => computeProfileCompletion(profile), [profile]);
  const reviewedYatraIds = useMemo(() => new Set(reviews.map((r) => r.yatra_id)), [reviews]);

  const myYatras = useMemo(
    () => buildMyYatraItems({ interests, bookings, yatraMap, reviewedYatraIds }),
    [interests, bookings, yatraMap, reviewedYatraIds],
  );

  const visibleYatras = useMemo(() => {
    if (yatraFilter === "all") return myYatras;
    return myYatras.filter((y) => y.category === yatraFilter);
  }, [myYatras, yatraFilter]);

  const receiptItems = useMemo<ReceiptViewItem[]>(() => {
    const bookingByPaymentId = new Map<string, RawBookingRow>();
    const bookingByYatraId = new Map<string, RawBookingRow>();
    for (const b of bookings) {
      if (b.payment_id) bookingByPaymentId.set(b.payment_id, b);
      if (!bookingByYatraId.has(b.yatra_id)) bookingByYatraId.set(b.yatra_id, b);
    }

    return payments.map((p) => {
      const meta = yatraMap.get(p.yatra_id);
      const booking = bookingByPaymentId.get(p.id) ?? bookingByYatraId.get(p.yatra_id);
      const routeLabel =
        meta?.starting_city_name && meta?.destination_name
          ? `${meta.starting_city_name} → ${meta.destination_name}`
          : meta?.destination_name ?? "";
      return {
        ...p,
        yatraName: meta?.name ?? "Trip",
        routeLabel,
        bookingStatus: booking?.status ?? (p.status === "succeeded" ? "confirmed" : "pending"),
      };
    });
  }, [payments, bookings, yatraMap]);

  const reviewItems = useMemo<ReviewViewItem[]>(
    () =>
      reviews.map((r) => {
        const meta = yatraMap.get(r.yatra_id);
        return {
          ...r,
          yatraName: meta?.name ?? "Completed Trip",
          organiserName:
            organiserNames.get(r.organiser_id) ?? meta?.organiser_name ?? "Trip Organiser",
        };
      }),
    [reviews, yatraMap, organiserNames],
  );

  const avatarUri = mediaUrl(profile?.photoPath);
  const age = ageYears(profile?.dateOfBirth);
  const occupationCatText = occupationLabel(profile?.occupationCategory) || "Not set";
  const occupationDetailText = profile?.occupationDetail?.trim()
    ? profile.occupationDetail
    : profile?.occupationCategory === "homemaker" || profile?.occupationCategory === "prefer_not_to_say"
      ? "Not required"
      : "Not provided";
  const supportSummary = [settings?.support_phone, settings?.support_email, settings?.support_whatsapp]
    .filter(Boolean)
    .join(" · ");

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getTravellerBottomClearance(insets.bottom) + 22;

  const sectionTabs: { key: ProfileSectionTab; label: string }[] = [
    { key: "yatras", label: "Trips" },
    { key: "receipts", label: "Receipts" },
    { key: "reviews", label: "Reviews" },
    { key: "settings", label: "Settings" },
  ];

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
            onRefresh={() => {
              void Promise.all([refresh(), load(true), refreshUnreadNotifications()]);
            }}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        {/* Top Soft Lavender Header + Hero Profile Card */}
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.heroTopWrap, { paddingTop: navbarHeight + 6 }]}
        >
          <View style={s.heroCard}>
            <View style={s.heroTopRow}>
              {avatarUri && !avatarFailed ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={s.avatar}
                  contentFit="cover"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <View style={s.avatarFallback}>
                  <Text style={s.avatarInitials}>
                    {initialsForName(profile?.fullName || "Traveller")}
                  </Text>
                </View>
              )}

              <View style={s.identityCol}>
                <Text style={s.heroName} numberOfLines={1}>
                  {profile?.fullName?.trim() || "Complete your name"}
                </Text>
                <View style={s.cityInline}>
                  <MapPin size={12} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  <Text style={s.homeCityText} numberOfLines={1}>
                    {cityName || "Add your home city"}
                  </Text>
                </View>
              </View>

              <Pressable
                style={({ pressed }) => [s.heroEditBtn, pressed && { opacity: 0.8 }]}
                onPress={() => router.push("/user/edit-profile")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <Pencil size={14} strokeWidth={2.1} color={homeTheme.colors.PRIMARY_PURPLE} />
              </Pressable>
            </View>

            {/* Quick 3-column Summary */}
            <View style={s.statsRow}>
              <Pressable style={s.statBox} onPress={() => setActiveTab("yatras")}>
                <Text style={s.statValue}>{myYatras.length}</Text>
                <Text style={s.statLabel}>Trips</Text>
              </Pressable>
              <View style={s.statDivider} />
              <Pressable style={s.statBox} onPress={() => setActiveTab("receipts")}>
                <Text style={s.statValue}>{receiptItems.length}</Text>
                <Text style={s.statLabel}>Receipts</Text>
              </Pressable>
              <View style={s.statDivider} />
              <Pressable style={s.statBox} onPress={() => setActiveTab("reviews")}>
                <Text style={s.statValue}>{reviewItems.length}</Text>
                <Text style={s.statLabel}>Reviews</Text>
              </Pressable>
            </View>

            {/* Sleek Profile Completion Strip */}
            <Pressable
              disabled={completion.isComplete}
              onPress={() => router.push("/user/edit-profile")}
              style={({ pressed }) => [
                s.completionStrip,
                !completion.isComplete && pressed && { opacity: 0.85 },
              ]}
            >
              <View style={s.completionHeaderRow}>
                <View style={s.completionLeftRow}>
                  <View
                    style={[
                      s.percentBadge,
                      completion.isComplete && s.percentBadgeDone,
                    ]}
                  >
                    {completion.isComplete ? (
                      <CheckCircle2
                        size={12}
                        strokeWidth={2.4}
                        color={homeTheme.colors.SUCCESS}
                      />
                    ) : null}
                    <Text
                      style={[
                        s.percentBadgeText,
                        completion.isComplete && s.percentBadgeTextDone,
                      ]}
                    >
                      {completion.percent}%
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.completionTitle}>
                      {completion.isComplete ? "Profile Ready" : "Profile Completion"}
                    </Text>
                    <Text style={s.completionSub} numberOfLines={1}>
                      {completion.isComplete
                        ? "All details completed for Trip requests"
                        : `Missing: ${completion.missingFields.join(", ")}`}
                    </Text>
                  </View>
                </View>

                {!completion.isComplete ? (
                  <ChevronRight
                    size={16}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                ) : null}
              </View>

              <View style={s.progressTrack}>
                <View
                  style={[
                    s.progressFill,
                    completion.isComplete && s.progressFillDone,
                    { width: `${completion.percent}%` },
                  ]}
                />
              </View>
            </Pressable>
          </View>
        </LinearGradient>

        <View style={s.bodyContainer}>
          {/* Collapsible Personal Information Card */}
          <View style={[s.card, s.personalInfoCard]}>
            <Pressable
              onPress={togglePersonalInfo}
              style={s.cardHeaderRow}
              accessibilityRole="button"
              accessibilityLabel="Toggle personal information"
            >
              <View style={s.cardHeaderLeft}>
                <View style={s.cardIconBadge}>
                  <UserRound size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle}>Personal Information</Text>
                  <Text style={s.cardSub} numberOfLines={1}>
                    {profile?.phone?.trim() || profile?.email?.trim() || "View personal details"}
                  </Text>
                </View>
              </View>

              <View style={s.headerMiniIconBtn}>
                <Animated.View style={{ transform: [{ rotate: infoChevronRotate }] }}>
                  <ChevronDown
                    size={16}
                    strokeWidth={2.2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                </Animated.View>
              </View>
            </Pressable>

            <Animated.View
              pointerEvents={personalInfoOpen ? "auto" : "none"}
              style={[
                s.accordionClip,
                { height: infoAnimatedHeight, opacity: infoBodyOpacity },
              ]}
            >
              <View
                style={s.infoMeasuredWrap}
                onLayout={(e) => {
                  const h = Math.ceil(e.nativeEvent.layout.height);
                  if (h > 0 && Math.abs(h - personalInfoHeight) > 1) {
                    setPersonalInfoHeight(h);
                  }
                }}
              >
                <View style={s.infoDivider} />
                <View style={s.infoGrid}>
                  <InfoRow label="Full Name" value={profile?.fullName?.trim() || "Not set"} />
                  <InfoRow label="Phone Number" value={profile?.phone?.trim() || "Not set"} />
                  <InfoRow label="Email" value={profile?.email?.trim() || "Not added"} />
                  <InfoRow
                    label="Date of Birth"
                    value={
                      profile?.dateOfBirth
                        ? isoToDdmmyyyy(profile.dateOfBirth)
                        : "Not set"
                    }
                  />
                  <InfoRow
                    label="Age"
                    value={age !== null ? `${age} years` : "Not set"}
                  />
                  <InfoRow label="Home City" value={cityName || "Not set"} />
                  <InfoRow label="Occupation" value={occupationCatText} />
                  <InfoRow label="Occupation Details" value={occupationDetailText} isLast />
                </View>
              </View>
            </Animated.View>
          </View>

          {/* Fixed-Row Segmented Section Switcher */}
          <View style={s.segmentedBar}>
            {sectionTabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={({ pressed }) => [
                    s.segmentItem,
                    active && s.segmentItemActive,
                    pressed && !active && { opacity: 0.78 },
                  ]}
                  onPress={() => setActiveTab(tab.key)}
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

          {error ? (
            <View style={s.errorBanner}>
              <Text style={s.errorText}>{error}</Text>
              <Pressable onPress={() => void load()}>
                <Text style={s.retryText}>Retry</Text>
              </Pressable>
            </View>
          ) : null}

          {loading ? (
            <ProfilePageSkeleton />
          ) : activeTab === "yatras" ? (
            <View style={s.sectionBody}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={s.subChipScroll}
                contentContainerStyle={s.subChipRow}
              >
                {YATRA_FILTER_CHIPS.map((chip) => {
                  const active = yatraFilter === chip.key;
                  return (
                    <Pressable
                      key={chip.key}
                      style={[s.subChip, active && s.subChipActive]}
                      onPress={() => setYatraFilter(chip.key)}
                    >
                      <Text style={[s.subChipText, active && s.subChipTextActive]}>
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {visibleYatras.length === 0 ? (
                <View style={s.emptyCard}>
                  <View style={s.emptyIconBox}>
                    <Compass size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.emptyTitle}>No Trips in this category</Text>
                  <Text style={s.emptySub}>
                    {yatraFilter === "all"
                      ? "Explore upcoming Trips and express interest to start planning your journey."
                      : `You don't have any Trips under "${YATRA_FILTER_CHIPS.find((c) => c.key === yatraFilter)?.label}".`}
                  </Text>
                  <Pressable style={s.primaryBtn} onPress={() => router.push("/user/search")}>
                    <Text style={s.primaryBtnText}>Discover Trips</Text>
                  </Pressable>
                </View>
              ) : (
                visibleYatras.map((item) => (
                  <ProfileYatraCard
                    key={item.key}
                    item={item}
                    onPressYatra={() => router.push(`/user/yatra/${item.yatraId}`)}
                    onPressPay={() =>
                      item.interestId &&
                      router.push({
                        pathname: "/user/booking-review/[interestId]",
                        params: { interestId: item.interestId },
                      })
                    }
                    onPressReview={() => {
                      const existing = reviews.find((r) => r.yatra_id === item.yatraId);
                      setReviewModalTarget({
                        yatraId: item.yatraId,
                        yatraName: item.yatraName,
                        organiserName: item.organiserName,
                        initialRating: existing?.rating ?? 5,
                        initialBody: existing?.body ?? "",
                        isEditing: Boolean(existing),
                      });
                    }}
                  />
                ))
              )}
            </View>
          ) : activeTab === "receipts" ? (
            <View style={s.sectionBody}>
              {receiptItems.length === 0 ? (
                <View style={s.emptyCard}>
                  <View style={s.emptyIconBox}>
                    <Receipt size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.emptyTitle}>No payment receipts yet</Text>
                  <Text style={s.emptySub}>
                    Completed Trip payments and receipts appear here once your interest request is
                    approved and paid.
                  </Text>
                </View>
              ) : (
                receiptItems.map((item) => (
                  <ProfileReceiptCard
                    key={item.id}
                    item={item}
                    onPressDetails={() => setSelectedReceipt(item)}
                  />
                ))
              )}
            </View>
          ) : activeTab === "reviews" ? (
            <View style={s.sectionBody}>
              {reviewItems.length === 0 ? (
                <View style={s.emptyCard}>
                  <View style={s.emptyIconBox}>
                    <Star size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.emptyTitle}>No reviews submitted yet</Text>
                  <Text style={s.emptySub}>
                    After completing a confirmed Trip, you can share a rating and review from My
                    Trips or the Trip detail page.
                  </Text>
                </View>
              ) : (
                reviewItems.map((rev) => (
                  <ProfileReviewCard
                    key={rev.id}
                    item={rev}
                    onEdit={() =>
                      setReviewModalTarget({
                        yatraId: rev.yatra_id,
                        yatraName: rev.yatraName,
                        organiserName: rev.organiserName,
                        initialRating: rev.rating,
                        initialBody: rev.body,
                        isEditing: true,
                      })
                    }
                  />
                ))
              )}
            </View>
          ) : (
            <View style={s.sectionBody}>
              {/* Notification Preferences */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <Bell size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Notification Preferences</Text>
                </View>

                <View style={s.prefWrap}>
                  <View style={s.prefRow}>
                    <View style={s.prefTextCol}>
                      <Text style={s.prefLabel}>Discovery Updates</Text>
                      <Text style={s.prefSub}>New Trips from your city & destinations</Text>
                    </View>
                    <Switch
                      value={Boolean(profile?.notifyDiscovery)}
                      onValueChange={() => void toggleNotificationPref("discovery")}
                      disabled={prefsBusy}
                      trackColor={{
                        false: homeTheme.colors.BORDER,
                        true: homeTheme.colors.PRIMARY_PURPLE,
                      }}
                      thumbColor={homeTheme.colors.WHITE}
                    />
                  </View>

                  <View style={s.prefRow}>
                    <View style={s.prefTextCol}>
                      <Text style={s.prefLabel}>Booking & Seat Alerts</Text>
                      <Text style={s.prefSub}>Approvals, payment & confirmation updates</Text>
                    </View>
                    <Switch
                      value={Boolean(profile?.notifyBooking)}
                      onValueChange={() => void toggleNotificationPref("booking")}
                      disabled={prefsBusy}
                      trackColor={{
                        false: homeTheme.colors.BORDER,
                        true: homeTheme.colors.PRIMARY_PURPLE,
                      }}
                      thumbColor={homeTheme.colors.WHITE}
                    />
                  </View>

                  <View style={s.prefRow}>
                    <View style={s.prefTextCol}>
                      <Text style={s.prefLabel}>Group & Travel Updates</Text>
                      <Text style={s.prefSub}>Messages & announcements from group chats</Text>
                    </View>
                    <Switch
                      value={Boolean(profile?.notifyTravel)}
                      onValueChange={() => void toggleNotificationPref("travel")}
                      disabled={prefsBusy}
                      trackColor={{
                        false: homeTheme.colors.BORDER,
                        true: homeTheme.colors.PRIMARY_PURPLE,
                      }}
                      thumbColor={homeTheme.colors.WHITE}
                    />
                  </View>
                </View>
              </View>

              {/* Legal & Policies + Support */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Legal & Policies</Text>
                </View>

                <Text style={s.privacyText}>
                  Public Trip profiles only display your photo, full name, home city, and
                  occupation. Phone number, email, date of birth, and emergency contact details
                  stay private.
                </Text>

                <View style={s.policyActionsCol}>
                  {TRAVELLER_POLICY_LIST_KEYS.map((docKey) => {
                    const live = legalStatus?.documents.find((d) => d.document_key === docKey);
                    const meta = live ?? getSeedLegalDocument(docKey);
                    const versionLabel =
                      docKey === "food_dietary_policy"
                        ? `v${meta.version} · Accepted per Trip booking`
                        : live?.accepted_version
                          ? `Accepted v${live.accepted_version}`
                          : `v${meta.version}`;
                    return (
                      <Pressable
                        key={docKey}
                        style={({ pressed }) => [s.policyLinkRow, pressed && { opacity: 0.8 }]}
                        onPress={() => openLegalDocumentScreen(docKey)}
                      >
                        <FileText size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                        <View style={{ flex: 1, gap: 1 }}>
                          <Text style={s.policyLinkText}>{meta.title}</Text>
                          <Text style={s.supportMeta}>{versionLabel}</Text>
                        </View>
                        <ChevronRight
                          size={15}
                          strokeWidth={2}
                          color={homeTheme.colors.SECONDARY_TEXT}
                        />
                      </Pressable>
                    );
                  })}

                  <Pressable
                    style={({ pressed }) => [s.policyLinkRow, pressed && { opacity: 0.8 }]}
                    onPress={() => router.push("/user/legal-policies")}
                  >
                    <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.policyLinkText}>All Legal & Policy Settings</Text>
                    <ChevronRight
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.SECONDARY_TEXT}
                    />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [s.policyLinkRow, pressed && { opacity: 0.8 }]}
                    onPress={() => router.push("/user/support")}
                  >
                    <Headphones
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                    />
                    <Text style={s.policyLinkText}>Contact Support</Text>
                    <ChevronRight
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.SECONDARY_TEXT}
                    />
                  </Pressable>
                </View>

                {supportSummary ? (
                  <Text style={s.supportMeta}>Support: {supportSummary}</Text>
                ) : null}
              </View>
            </View>
          )}

          {/* Log Out CTA */}
          <Pressable
            style={({ pressed }) => [
              s.logoutBtn,
              logoutBusy && { opacity: 0.65 },
              pressed && !logoutBusy && { opacity: 0.88 },
            ]}
            onPress={() => void handleLogout()}
            disabled={logoutBusy}
          >
            {logoutBusy ? (
              <ActivityIndicator color="#B42318" size="small" />
            ) : (
              <>
                <LogOut size={16} strokeWidth={2} color="#B42318" />
                <Text style={s.logoutBtnText}>Log Out</Text>
              </>
            )}
          </Pressable>

          {/* Delete Account CTA */}
          <Pressable
            style={({ pressed }) => [s.deleteAccountBtn, pressed && { opacity: 0.78 }]}
            onPress={() => setDeleteModalOpen(true)}
            disabled={logoutBusy}
          >
            <Trash2 size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <Text style={s.deleteAccountBtnText}>Delete Account</Text>
          </Pressable>
        </View>
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
      />

      {/* Receipt Details Bottom Sheet Modal */}
      <Modal
        visible={Boolean(selectedReceipt)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedReceipt(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setSelectedReceipt(null)}>
          <Pressable
            style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
            onPress={() => undefined}
          >
            <View style={s.modalHandle} />
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Payment Receipt</Text>
              <Pressable
                onPress={() => setSelectedReceipt(null)}
                hitSlop={8}
                style={s.modalCloseBtn}
              >
                <X size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            </View>

            {selectedReceipt ? (
              <View style={s.infoGrid}>
                <InfoRow
                  label="Receipt Number"
                  value={selectedReceipt.receipt_number || "Pending"}
                />
                <InfoRow label="Trip" value={selectedReceipt.yatraName} />
                {selectedReceipt.routeLabel ? (
                  <InfoRow label="Route" value={selectedReceipt.routeLabel} />
                ) : null}
                <InfoRow
                  label="Amount Paid"
                  value={`₹${Number(selectedReceipt.amount).toLocaleString("en-IN")}`}
                />
                <InfoRow label="Payment Date" value={selectedReceipt.created_at.slice(0, 10)} />
                <InfoRow
                  label="Method / Provider"
                  value={`${selectedReceipt.method} (${selectedReceipt.provider})`}
                />
                <InfoRow label="Payment Status" value={selectedReceipt.status} />
                <InfoRow label="Booking Status" value={selectedReceipt.bookingStatus} />
                <InfoRow
                  label="Refund Requested"
                  value={selectedReceipt.refund_requested ? "Yes" : "No"}
                  isLast={!selectedReceipt.provider_payment_id}
                />
                {selectedReceipt.provider_payment_id ? (
                  <InfoRow
                    label="Reference ID"
                    value={selectedReceipt.provider_payment_id}
                    isLast
                  />
                ) : null}
              </View>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Policy Modal */}
      <Modal
        visible={Boolean(policyModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setPolicyModal(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setPolicyModal(null)}>
          <Pressable
            style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
            onPress={() => undefined}
          >
            <View style={s.modalHandle} />
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{policyModal?.title}</Text>
              <Pressable onPress={() => setPolicyModal(null)} hitSlop={8} style={s.modalCloseBtn}>
                <X size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              <Text style={s.privacyText}>{policyModal?.body}</Text>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <ReviewSheetModal
        visible={Boolean(reviewModalTarget)}
        yatraId={reviewModalTarget?.yatraId ?? null}
        yatraName={reviewModalTarget?.yatraName}
        organiserName={reviewModalTarget?.organiserName}
        initialRating={reviewModalTarget?.initialRating}
        initialBody={reviewModalTarget?.initialBody}
        isEditing={reviewModalTarget?.isEditing}
        onClose={() => setReviewModalTarget(null)}
        onSubmitted={() => load(true)}
      />

      <DeleteAccountModal
        visible={deleteModalOpen}
        roleLabel="Traveller"
        onClose={() => setDeleteModalOpen(false)}
        onDeleted={async () => {
          setDeleteModalOpen(false);
          await signOut();
          router.replace("/login");
        }}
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

  heroTopWrap: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  heroCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 13,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  avatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.22)",
  },
  avatarInitials: {
    fontSize: 19,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroName: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  rolePill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rolePillText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  cityInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    flexShrink: 1,
  },
  homeCityText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flexShrink: 1,
  },
  heroEditBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  editBtnText: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    paddingVertical: 9,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  statValue: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  statLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: homeTheme.colors.BORDER,
  },

  completionStrip: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    paddingTop: 11,
    gap: 8,
  },
  completionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  completionLeftRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  percentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  percentBadgeDone: {
    backgroundColor: "#ECFDF3",
  },
  percentBadgeText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  percentBadgeTextDone: {
    color: homeTheme.colors.SUCCESS,
  },
  completionTitle: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  completionSub: {
    fontSize: 11,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  progressTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderRadius: 999,
  },
  progressFillDone: {
    backgroundColor: homeTheme.colors.SUCCESS,
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 14,
  },

  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 10,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  personalInfoCard: {
    gap: 0,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  cardIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cardSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 1,
  },
  cardHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerMiniIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  accordionClip: {
    overflow: "hidden",
  },
  infoMeasuredWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  infoDivider: {
    marginTop: 10,
    marginBottom: 4,
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  cardTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  infoGrid: {
    gap: 2,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  infoValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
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

  subChipScroll: {
    flexGrow: 0,
  },
  subChipRow: {
    gap: 7,
    paddingBottom: 2,
  },
  subChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  subChipActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.4)",
  },
  subChipText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  subChipTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  sectionBody: {
    gap: 10,
  },

  sectionHairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
    marginVertical: 2,
  },
  subHeading: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  prefWrap: {
    gap: 8,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 4,
  },
  prefTextCol: {
    flex: 1,
    gap: 1,
  },
  prefLabel: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  prefSub: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  privacyText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  policyActionsCol: {
    gap: 6,
  },
  policyLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  policyLinkText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  supportMeta: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 8,
  },
  emptyIconBox: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  retryText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  logoutBtn: {
    marginTop: 4,
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#FECDCA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutBtnText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: "#B42318",
  },
  deleteAccountBtn: {
    height: 40,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  deleteAccountBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.38)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "78%",
    gap: 10,
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 15.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
});
