import { ageYears, occupationLabel } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import { initialsForName } from "@/src/features/chat/chatHelpers";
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
import { colors } from "@/src/theme";

const YATRA_FILTER_CHIPS: { key: MyYatraStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "interested", label: "Interested" },
  { key: "approved", label: "Approved" },
  { key: "confirmed", label: "Confirmed" },
  { key: "waitlisted", label: "Waitlisted" },
  { key: "completed", label: "Completed" },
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

type ReceiptViewItem = RawPaymentRow & {
  yatraName: string;
  routeLabel: string;
  bookingStatus: string;
};

type ReviewViewItem = RawReviewRow & {
  yatraName: string;
  organiserName: string;
};

function statusTone(category: Exclude<MyYatraStatusFilter, "all">): {
  bg: string;
  fg: string;
} {
  switch (category) {
    case "confirmed":
    case "completed":
      return { bg: colors.successSoft, fg: colors.success };
    case "approved":
      return { bg: "#FEF3C7", fg: "#92400E" };
    case "waitlisted":
      return { bg: colors.purpleSoft, fg: colors.purpleDark };
    case "cancelled":
      return { bg: "#FDECEC", fg: colors.danger };
    default:
      return { bg: colors.purpleSoft, fg: colors.purple };
  }
}

function ProfileSkeleton() {
  return (
    <View style={s.skeletonWrap}>
      <View style={s.skeletonCard} />
      <View style={s.skeletonCardSmall} />
    </View>
  );
}

export default function ProfileScreen() {
  const { profile, signOut, refresh } = useSession();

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

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptViewItem | null>(null);
  const [policyModal, setPolicyModal] = useState<{ title: string; body: string } | null>(null);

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
      void load();
    }, [load]),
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
        yatraName: meta?.name ?? "Yatra",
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
          yatraName: meta?.name ?? "Completed Yatra",
          organiserName:
            organiserNames.get(r.organiser_id) ?? meta?.organiser_name ?? "Yatra Organiser",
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

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refresh();
              void load(true);
            }}
            tintColor={colors.purple}
            colors={[colors.purple]}
          />
        }
      >
        {/* Profile Header Card */}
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

            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={s.heroName} numberOfLines={1}>
                {profile?.fullName?.trim() || "Complete your name"}
              </Text>
              <View style={s.badgeRow}>
                <View style={s.rolePill}>
                  <Text style={s.rolePillText}>Traveller</Text>
                </View>
                <Text style={s.homeCityText} numberOfLines={1}>
                  {cityName || "No home city"}
                </Text>
              </View>
            </View>

            <Pressable style={s.editBtn} onPress={() => router.push("/user/edit-profile")}>
              <Text style={s.editBtnText}>Edit Profile</Text>
            </Pressable>
          </View>

          {/* Profile Completion Indicator */}
          <View style={[s.completionBox, completion.isComplete && s.completionBoxDone]}>
            <View style={s.completionTop}>
              <Text style={[s.completionTitle, completion.isComplete && s.completionTitleDone]}>
                {completion.isComplete
                  ? "Profile Complete (100%)"
                  : `Profile ${completion.percent}% Complete (${completion.completedCount}/${completion.totalCount})`}
              </Text>
              {!completion.isComplete ? (
                <Pressable onPress={() => router.push("/user/edit-profile")}>
                  <Text style={s.completeLink}>Complete Now →</Text>
                </Pressable>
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
            {!completion.isComplete ? (
              <Text style={s.completionHint}>
                Add {completion.missingFields.join(", ")} before submitting interest in a Yatra. You
                can still browse Home, Search and Chats freely.
              </Text>
            ) : null}
          </View>
        </View>

        {/* Personal Information */}
        <View style={s.card}>
          <View style={s.cardHeaderRow}>
            <Text style={s.cardTitle}>Personal Information</Text>
            <Pressable onPress={() => router.push("/user/edit-profile")} hitSlop={8}>
              <Text style={s.cardEditLink}>Edit</Text>
            </Pressable>
          </View>

          <View style={s.infoGrid}>
            <InfoRow label="Full Name" value={profile?.fullName?.trim() || "Not set"} />
            <InfoRow label="Phone Number" value={profile?.phone?.trim() || "Not set"} />
            <InfoRow label="Email" value={profile?.email?.trim() || "Not added"} />
            <InfoRow
              label="Date of Birth"
              value={
                profile?.dateOfBirth
                  ? `${profile.dateOfBirth}${age !== null ? ` (${age} yrs)` : ""}`
                  : "Not set"
              }
            />
            <InfoRow label="Home City" value={cityName || "Not set"} />
            <InfoRow label="Occupation Category" value={occupationCatText} />
            <InfoRow label="Occupation Details" value={occupationDetailText} isLast />
          </View>
        </View>

        {/* Section Switcher */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.sectionTabRow}
        >
          {(
            [
              { key: "yatras", label: `My Yatras (${myYatras.length})` },
              { key: "receipts", label: `Receipts (${receiptItems.length})` },
              { key: "reviews", label: `My Reviews (${reviewItems.length})` },
              { key: "settings", label: "Settings" },
            ] as { key: ProfileSectionTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[s.sectionTab, active && s.sectionTabActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text style={[s.sectionTabText, active && s.sectionTabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? (
          <View style={s.errorBanner}>
            <Text style={s.errorText}>{error}</Text>
            <Pressable onPress={() => void load()}>
              <Text style={s.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <ProfileSkeleton />
        ) : activeTab === "yatras" ? (
          <View style={s.sectionBody}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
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
                <Text style={s.emptyTitle}>No Yatras in this category</Text>
                <Text style={s.emptySub}>
                  {yatraFilter === "all"
                    ? "Explore upcoming Yatras and express interest to start planning your pilgrimage."
                    : `You don't have any Yatras under "${YATRA_FILTER_CHIPS.find((c) => c.key === yatraFilter)?.label}".`}
                </Text>
                <Pressable style={s.primaryBtn} onPress={() => router.push("/user/search")}>
                  <Text style={s.primaryBtnText}>Discover Yatras</Text>
                </Pressable>
              </View>
            ) : (
              visibleYatras.map((item) => {
                const tone = statusTone(item.category);
                return (
                  <View key={item.key} style={s.itemCard}>
                    <View style={s.itemTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.itemTitle}>{item.yatraName}</Text>
                        <Text style={s.itemMeta}>
                          {item.organiserName}
                          {item.routeLabel ? ` · ${item.routeLabel}` : ""}
                        </Text>
                        {item.dateLabel ? <Text style={s.itemDate}>{item.dateLabel}</Text> : null}
                      </View>
                      <View style={[s.statusPill, { backgroundColor: tone.bg }]}>
                        <Text style={[s.statusPillText, { color: tone.fg }]}>
                          {item.statusLabel}
                        </Text>
                      </View>
                    </View>

                    {item.rejectionReason ? (
                      <Text style={s.reasonText}>Note: {item.rejectionReason}</Text>
                    ) : null}

                    <View style={s.itemActions}>
                      {item.canPay && item.interestId ? (
                        <Pressable
                          style={s.primaryBtnSmall}
                          onPress={() =>
                            router.push({
                              pathname: "/user/pay/[interestId]",
                              params: { interestId: item.interestId! },
                            })
                          }
                        >
                          <Text style={s.primaryBtnText}>Pay Now</Text>
                        </Pressable>
                      ) : null}

                      {item.canReview ? (
                        <Pressable
                          style={s.primaryBtnSmall}
                          onPress={() =>
                            router.push({
                              pathname: "/user/review/[yatraId]",
                              params: { yatraId: item.yatraId },
                            })
                          }
                        >
                          <Text style={s.primaryBtnText}>Write Review</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        style={s.ghostBtnSmall}
                        onPress={() => router.push(`/user/yatra/${item.yatraId}`)}
                      >
                        <Text style={s.ghostBtnText}>View Yatra</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : activeTab === "receipts" ? (
          <View style={s.sectionBody}>
            {receiptItems.length === 0 ? (
              <View style={s.emptyCard}>
                <Text style={s.emptyTitle}>No payment receipts yet</Text>
                <Text style={s.emptySub}>
                  Completed Yatra payments and receipts appear here once your interest request is
                  approved and paid.
                </Text>
              </View>
            ) : (
              receiptItems.map((item) => (
                <View key={item.id} style={s.itemCard}>
                  <View style={s.itemTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.itemTitle}>{item.yatraName}</Text>
                      <Text style={s.amountText}>
                        ₹{Number(item.amount).toLocaleString("en-IN")}
                      </Text>
                      <Text style={s.itemMeta}>
                        {item.created_at.slice(0, 10)} · Booking: {item.bookingStatus}
                      </Text>
                      <Text style={s.itemDate}>
                        Receipt: {item.receipt_number || "Pending receipt"}
                      </Text>
                    </View>
                    <View
                      style={[
                        s.statusPill,
                        {
                          backgroundColor:
                            item.status === "succeeded" ? colors.successSoft : colors.purpleSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          s.statusPillText,
                          { color: item.status === "succeeded" ? colors.success : colors.purpleDark },
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <View style={s.itemActions}>
                    <Pressable style={s.ghostBtnSmall} onPress={() => setSelectedReceipt(item)}>
                      <Text style={s.ghostBtnText}>Receipt Details</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : activeTab === "reviews" ? (
          <View style={s.sectionBody}>
            {reviewItems.length === 0 ? (
              <View style={s.emptyCard}>
                <Text style={s.emptyTitle}>No reviews submitted yet</Text>
                <Text style={s.emptySub}>
                  After completing a confirmed Yatra, you can share a rating and review from My
                  Yatras or the Yatra detail page.
                </Text>
              </View>
            ) : (
              reviewItems.map((rev) => (
                <View key={rev.id} style={s.itemCard}>
                  <View style={s.itemTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.itemTitle}>{rev.yatraName}</Text>
                      <Text style={s.itemMeta}>{rev.organiserName}</Text>
                    </View>
                    <View style={s.ratingBadge}>
                      <Text style={s.ratingText}>★ {rev.rating}/5</Text>
                    </View>
                  </View>
                  {rev.body ? <Text style={s.reviewBody}>{rev.body}</Text> : null}
                  <View style={s.reviewFooter}>
                    <Text style={s.itemDate}>
                      {rev.created_at.slice(0, 10)} · Status: {rev.status}
                    </Text>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/user/review/[yatraId]",
                          params: { yatraId: rev.yatra_id },
                        })
                      }
                    >
                      <Text style={s.cardEditLink}>Edit Review</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={s.sectionBody}>
            {/* Settings: Account Information & Notifications */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Account Information</Text>
              <View style={s.infoGrid}>
                <InfoRow label="Role" value="Traveller" />
                <InfoRow label="Phone" value={profile?.phone || "—"} />
                <InfoRow
                  label="Status"
                  value={profile?.isActive ? "Active" : "Inactive"}
                  isLast
                />
              </View>

              <Text style={[s.cardTitle, { marginTop: 10 }]}>Notification Preferences</Text>
              <View style={s.prefWrap}>
                <Pressable
                  style={[s.prefRow, profile?.notifyDiscovery && s.prefRowActive]}
                  onPress={() => void toggleNotificationPref("discovery")}
                  disabled={prefsBusy}
                >
                  <Text style={s.prefLabel}>Discovery Updates</Text>
                  <Text style={s.prefVal}>{profile?.notifyDiscovery ? "On" : "Off"}</Text>
                </Pressable>
                <Pressable
                  style={[s.prefRow, profile?.notifyBooking && s.prefRowActive]}
                  onPress={() => void toggleNotificationPref("booking")}
                  disabled={prefsBusy}
                >
                  <Text style={s.prefLabel}>Booking & Seat Alerts</Text>
                  <Text style={s.prefVal}>{profile?.notifyBooking ? "On" : "Off"}</Text>
                </Pressable>
                <Pressable
                  style={[s.prefRow, profile?.notifyTravel && s.prefRowActive]}
                  onPress={() => void toggleNotificationPref("travel")}
                  disabled={prefsBusy}
                >
                  <Text style={s.prefLabel}>Group & Travel Updates</Text>
                  <Text style={s.prefVal}>{profile?.notifyTravel ? "On" : "Off"}</Text>
                </Pressable>
              </View>
            </View>

            {/* Settings: Privacy */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Privacy & Safety</Text>
              <Text style={s.privacyText}>
                Public Yatra profiles only display your profile photo, full name, home city, and
                occupation category/details. Your phone number, email, date of birth, and emergency
                contact details are kept private and are never returned by public profile queries.
              </Text>

              <View style={s.itemActions}>
                <Pressable
                  style={s.ghostBtnSmall}
                  onPress={() =>
                    setPolicyModal({
                      title: "Privacy Policy",
                      body:
                        settings?.privacy ||
                        "Your personal contact information is protected and visible only to you and verified organisers for bookings you submit.",
                    })
                  }
                >
                  <Text style={s.ghostBtnText}>Privacy Policy</Text>
                </Pressable>
                <Pressable
                  style={s.ghostBtnSmall}
                  onPress={() =>
                    setPolicyModal({
                      title: "Terms & Cancellation",
                      body:
                        [settings?.terms, settings?.cancellation_policy].filter(Boolean).join("\n\n") ||
                        "Standard Yatra booking terms and cancellation guidelines apply.",
                    })
                  }
                >
                  <Text style={s.ghostBtnText}>Terms & Cancellation</Text>
                </Pressable>
              </View>

              {supportSummary ? <Text style={s.itemDate}>Support: {supportSummary}</Text> : null}
              <Pressable
                style={[s.ghostBtnSmall, { alignSelf: "flex-start" }]}
                onPress={() => router.push("/user/support")}
              >
                <Text style={s.ghostBtnText}>Contact Support</Text>
              </Pressable>
            </View>

            {/* Settings: Logout */}
            <Pressable
              style={[s.logoutBtn, logoutBusy && { opacity: 0.65 }]}
              onPress={() => void handleLogout()}
              disabled={logoutBusy}
            >
              {logoutBusy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={s.logoutBtnText}>Log Out</Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Receipt Details Modal */}
      <Modal
        visible={Boolean(selectedReceipt)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedReceipt(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setSelectedReceipt(null)}>
          <Pressable style={s.modalCard} onPress={() => {}}>
            <View style={s.cardHeaderRow}>
              <Text style={s.modalTitle}>Payment Receipt</Text>
              <Pressable onPress={() => setSelectedReceipt(null)}>
                <Text style={s.cardEditLink}>Close</Text>
              </Pressable>
            </View>
            {selectedReceipt ? (
              <View style={s.infoGrid}>
                <InfoRow
                  label="Receipt Number"
                  value={selectedReceipt.receipt_number || "Pending"}
                />
                <InfoRow label="Yatra" value={selectedReceipt.yatraName} />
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
        animationType="fade"
        onRequestClose={() => setPolicyModal(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setPolicyModal(null)}>
          <Pressable style={s.modalCard} onPress={() => {}}>
            <View style={s.cardHeaderRow}>
              <Text style={s.modalTitle}>{policyModal?.title}</Text>
              <Pressable onPress={() => setPolicyModal(null)}>
                <Text style={s.cardEditLink}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              <Text style={s.privacyText}>{policyModal?.body}</Text>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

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

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 36, gap: 14 },

  heroCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.purpleSoft,
  },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#DFCAF6",
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  heroName: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  rolePill: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rolePillText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.purple,
  },
  homeCityText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.muted,
    flexShrink: 1,
  },
  editBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  editBtnText: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: "700",
  },

  completionBox: {
    backgroundColor: "#FAF5FF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E4D3F9",
    gap: 8,
  },
  completionBoxDone: {
    backgroundColor: colors.successSoft,
    borderColor: "#C5E8D1",
  },
  completionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  completionTitle: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  completionTitleDone: {
    color: colors.success,
  },
  completeLink: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.purple,
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: "#E8DCF6",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.purple,
    borderRadius: 999,
  },
  progressFillDone: {
    backgroundColor: colors.success,
  },
  completionHint: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
  },

  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  cardEditLink: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purple,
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
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontSize: 13,
    color: colors.muted,
    fontWeight: "600",
  },
  infoValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 13.5,
    color: colors.ink,
    fontWeight: "600",
  },

  sectionTabRow: {
    gap: 8,
    paddingVertical: 2,
  },
  sectionTab: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sectionTabActive: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  sectionTabText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  sectionTabTextActive: {
    color: colors.white,
  },

  subChipRow: {
    gap: 8,
    paddingBottom: 4,
  },
  subChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  subChipActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  subChipTextActive: {
    color: colors.purpleDark,
    fontWeight: "800",
  },

  sectionBody: {
    gap: 12,
  },
  itemCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  itemTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  itemTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: colors.ink,
  },
  itemMeta: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  itemDate: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  amountText: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.purpleDark,
    marginTop: 3,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  reasonText: {
    fontSize: 12.5,
    color: colors.danger,
  },
  itemActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryBtnSmall: {
    backgroundColor: colors.purple,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  ghostBtnSmall: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  ghostBtnText: {
    color: colors.purpleDark,
    fontSize: 13,
    fontWeight: "700",
  },

  ratingBadge: {
    backgroundColor: "#FEF8E6",
    borderWidth: 1,
    borderColor: "#F2D785",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ratingText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#8E6307",
  },
  reviewBody: {
    fontSize: 13.5,
    color: colors.ink,
    lineHeight: 20,
  },
  reviewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  prefWrap: {
    gap: 8,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  prefRowActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: "#DEC8F7",
  },
  prefLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  prefVal: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.purple,
  },

  privacyText: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 19,
  },
  logoutBtn: {
    minHeight: 48,
    backgroundColor: colors.danger,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "800",
  },

  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },

  errorBanner: {
    backgroundColor: "#FDECEC",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: colors.danger,
    fontWeight: "600",
  },
  retryText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.purple,
  },

  skeletonWrap: { gap: 12 },
  skeletonCard: {
    height: 110,
    backgroundColor: "#EFEAF5",
    borderRadius: 16,
  },
  skeletonCardSmall: {
    height: 84,
    backgroundColor: "#F4EFFA",
    borderRadius: 16,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(33, 24, 43, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
});
