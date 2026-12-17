import { formatFoodArrangementsSummary } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  BedDouble,
  Bus,
  Calendar,
  ExternalLink,
  FileText,
  MapPin,
  ShieldCheck,
  Utensils,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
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
import { PayDetailSkeleton } from "@/src/features/home/UserLoader";
import {
  LegalCheckboxRow,
  openLegalDocumentScreen,
} from "@/src/features/legal/LegalComponents";
import {
  fetchBookingReviewDetails,
  recordBookingPolicyAcceptance,
  type BookingReviewDetails,
} from "@/src/features/legal/legalService";
import { homeTheme } from "@/src/theme";

export default function BookingPolicyConfirmationScreen() {
  const { interestId: rawInterestId } = useLocalSearchParams<{ interestId: string | string[] }>();
  const interestId = Array.isArray(rawInterestId) ? rawInterestId[0] : rawInterestId;

  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [details, setDetails] = useState<BookingReviewDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [itineraryReviewed, setItineraryReviewed] = useState(false);
  const [accommodationTransportReviewed, setAccommodationTransportReviewed] = useState(false);
  const [foodPolicyAccepted, setFoodPolicyAccepted] = useState(false);
  const [refundPolicyReviewed, setRefundPolicyReviewed] = useState(false);
  const [independentOrganiserAcknowledged, setIndependentOrganiserAcknowledged] = useState(false);

  const load = useCallback(async () => {
    if (!interestId) {
      setLoading(false);
      setError("Missing interest reference.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBookingReviewDetails(interestId);
      if (data.already_accepted || data.has_pending_or_paid || data.interest_status === "confirmed") {
        router.replace({
          pathname: "/user/pay/[interestId]",
          params: { interestId },
        });
        return;
      }
      setDetails(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load booking review details.");
    } finally {
      setLoading(false);
    }
  }, [interestId]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  const allChecked =
    itineraryReviewed &&
    accommodationTransportReviewed &&
    foodPolicyAccepted &&
    refundPolicyReviewed &&
    independentOrganiserAcknowledged;

  async function continueToPayment() {
    if (!interestId) return;
    if (!allChecked) {
      setError("Please select all five confirmations before continuing to payment.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await recordBookingPolicyAcceptance({
        interestId,
        itineraryReviewed,
        accommodationTransportReviewed,
        foodPolicyAccepted,
        refundPolicyReviewed,
        independentOrganiserAcknowledged,
      });
      router.replace({
        pathname: "/user/pay/[interestId]",
        params: { interestId },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your confirmation.");
    } finally {
      setBusy(false);
    }
  }

  const mealSummary = details
    ? formatFoodArrangementsSummary(details.food_options, details.food_other_details, details.food)
    : "";

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
        >
          <View style={s.badgePill}>
            <ShieldCheck size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.badgeText}>Pre-Payment Confirmation</Text>
          </View>
          <Text style={s.title}>Review Before Booking</Text>
          <Text style={s.subtitle}>
            Review this Yatra&apos;s meal arrangements, travel details, and cancellation policy before
            paying.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          {loading ? (
            <PayDetailSkeleton />
          ) : error && !details ? (
            <View style={s.errorCard}>
              <AlertCircle size={18} strokeWidth={2} color="#B42318" />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : details ? (
            <>
              {details.reconfirm_reason ? (
                <View style={s.warnBanner}>
                  <AlertTriangle size={16} strokeWidth={2.2} color="#92400E" />
                  <Text style={s.warnBannerText}>{details.reconfirm_reason}</Text>
                </View>
              ) : null}

              <View style={s.card}>
                <View style={s.summaryTopRow}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.yatraTitle}>{details.yatra_name}</Text>
                    <Text style={s.organiserText}>Organised by {details.organiser_name}</Text>
                  </View>
                  <View style={s.pricePill}>
                    <Text style={s.priceText}>
                      ₹{Number(details.package_price).toLocaleString("en-IN")}
                    </Text>
                  </View>
                </View>

                <View style={s.metaRow}>
                  <MapPin size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.metaText}>
                    {details.starting_city_name} → {details.destination_name}
                  </Text>
                </View>

                <View style={s.metaRow}>
                  <Calendar size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.metaText}>
                    {formatYatraDateRange(details.departure_date, details.return_date)} ·{" "}
                    {details.duration_days} {details.duration_days === 1 ? "day" : "days"}
                  </Text>
                </View>

                <View style={s.divider} />

                <View style={s.detailItem}>
                  <View style={s.detailIcon}>
                    <Utensils size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.detailLabel}>Meal arrangements</Text>
                    <Text style={s.detailValue}>{mealSummary}</Text>
                  </View>
                </View>

                <View style={s.detailItem}>
                  <View style={s.detailIcon}>
                    <BedDouble size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.detailLabel}>Accommodation</Text>
                    <Text style={s.detailValue}>
                      {details.accommodation?.trim() || "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={s.detailItem}>
                  <View style={s.detailIcon}>
                    <Bus size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.detailLabel}>Transport</Text>
                    <Text style={s.detailValue}>
                      {details.transportation?.trim() || "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={s.divider} />

                <View style={{ gap: 4 }}>
                  <Text style={s.detailLabel}>Organiser&apos;s Cancellation & Refund Policy</Text>
                  <Text style={s.detailValue}>
                    {details.terms?.trim() ||
                      "No separate cancellation wording entered by organiser. Standard JainVerse Cancellation & Refund Policy disclosures apply."}
                  </Text>
                </View>

                <View style={s.linksRow}>
                  <Pressable
                    onPress={() => openLegalDocumentScreen("food_dietary_policy")}
                    style={({ pressed }) => [s.linkChip, pressed && { opacity: 0.85 }]}
                  >
                    <FileText size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.linkChipText}>
                      Food & Dietary Policy (v{details.food_policy_version})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => openLegalDocumentScreen("cancellation_refund_policy")}
                    style={({ pressed }) => [s.linkChip, pressed && { opacity: 0.85 }]}
                  >
                    <FileText size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.linkChipText}>
                      Cancellation & Refund Policy (v{details.cancellation_policy_version})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/user/yatra/[id]", params: { id: details.yatra_id } })
                    }
                    style={({ pressed }) => [s.linkChip, pressed && { opacity: 0.85 }]}
                  >
                    <ExternalLink size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.linkChipText}>Full Yatra Details</Text>
                  </Pressable>
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.sectionTitle}>Required confirmations</Text>

                <LegalCheckboxRow
                  checked={itineraryReviewed}
                  onToggle={() => {
                    setItineraryReviewed((v) => !v);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                  accessibilityLabel="I have reviewed the itinerary, dates, price, inclusions and exclusions"
                >
                  <Text style={s.checkText}>
                    I have reviewed the itinerary, dates, price, inclusions and exclusions.
                  </Text>
                </LegalCheckboxRow>

                <LegalCheckboxRow
                  checked={accommodationTransportReviewed}
                  onToggle={() => {
                    setAccommodationTransportReviewed((v) => !v);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                  accessibilityLabel="I have reviewed the accommodation, transport and food arrangements"
                >
                  <Text style={s.checkText}>
                    I have reviewed the accommodation, transport and food arrangements.
                  </Text>
                </LegalCheckboxRow>

                <LegalCheckboxRow
                  checked={foodPolicyAccepted}
                  onToggle={() => {
                    setFoodPolicyAccepted((v) => !v);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                  accessibilityLabel="I have read and agree to the Food and Dietary Policy"
                >
                  <Text style={s.checkText}>
                    I have read and agree to the{" "}
                    <Text
                      style={s.inlineDoc}
                      onPress={(e) => {
                        e.stopPropagation();
                        openLegalDocumentScreen("food_dietary_policy");
                      }}
                    >
                      Food & Dietary Policy
                    </Text>
                    .
                  </Text>
                </LegalCheckboxRow>

                <LegalCheckboxRow
                  checked={refundPolicyReviewed}
                  onToggle={() => {
                    setRefundPolicyReviewed((v) => !v);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                  accessibilityLabel="I have read the organiser's cancellation and refund policy"
                >
                  <Text style={s.checkText}>
                    I have read the organiser&apos;s cancellation and refund policy.
                  </Text>
                </LegalCheckboxRow>

                <LegalCheckboxRow
                  checked={independentOrganiserAcknowledged}
                  onToggle={() => {
                    setIndependentOrganiserAcknowledged((v) => !v);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                  accessibilityLabel="I understand that this Yatra is organised by an independent organiser"
                >
                  <Text style={s.checkText}>
                    I understand that this Yatra is organised by an independent organiser.
                  </Text>
                </LegalCheckboxRow>
              </View>

              {error ? (
                <View style={s.errorCard}>
                  <AlertCircle size={15} strokeWidth={2} color="#B42318" />
                  <Text style={s.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => void continueToPayment()}
                disabled={busy || !allChecked}
                style={({ pressed }) => [
                  s.primaryBtn,
                  (!allChecked || busy) && s.primaryBtnDisabled,
                  pressed && allChecked && !busy && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Continue to Payment"
              >
                {busy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.primaryBtnText}>Continue to Payment</Text>
                )}
              </Pressable>
            </>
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
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  content: { flexGrow: 1 },
  heroHeader: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 5,
  },
  badgePill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 22,
    lineHeight: 27,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 20,
    gap: 12,
  },
  warnBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: "#FEF7E6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F5D999",
    padding: 12,
  },
  warnBannerText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    fontSize: 12,
    lineHeight: 17,
    color: "#92400E",
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 11,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  yatraTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 16.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  organiserText: {
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pricePill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  priceText: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  metaText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  divider: {
    height: 1,
    backgroundColor: homeTheme.colors.BORDER,
    marginVertical: 2,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  detailIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  detailLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  detailValue: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    lineHeight: 18.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  linksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  linkChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  linkChipText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 15,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  checkText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  inlineDoc: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECDCA",
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    fontSize: 12.5,
    color: "#B42318",
  },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnDisabled: {
    opacity: 0.5,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 14.5,
    color: homeTheme.colors.WHITE,
  },
});
