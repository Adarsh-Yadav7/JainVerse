import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileEdit,
  IndianRupee,
  Lock,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YatraDataRetentionCard } from "@/src/components/YatraDataRetentionCard";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type YatraDetail = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
  package_price: number;
  completed_at: string | null;
  data_deletion_at: string | null;
  temp_data_deleted_at: string | null;
};

function statusStyle(status: string) {
  switch (status) {
    case "published":
      return { bg: "#E8F7EF", fg: homeTheme.colors.SUCCESS };
    case "completed":
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
    case "cancelled":
      return { bg: "#FFF1F3", fg: "#B4233C" };
    case "pending_review":
    case "registration_closed":
      return { bg: "#FEF7E6", fg: "#B45309" };
    default:
      return { bg: "#F2EFF6", fg: homeTheme.colors.SECONDARY_TEXT };
  }
}

export default function OrganiserYatraScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const { id } = useLocalSearchParams<{ id: string }>();
  const [yatra, setYatra] = useState<YatraDetail | null>(null);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [galleryStatus, setGalleryStatus] = useState<string | null>(null);
  const [photoCount, setPhotoCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: yData, error: yErr }, { data: cardData }, { data: galData }, { count: pCount }] =
        await Promise.all([
          supabase
            .from("yatras")
            .select(
              "id, name, status, departure_date, return_date, total_seats, package_price, completed_at, data_deletion_at, temp_data_deleted_at",
            )
            .eq("id", id)
            .maybeSingle(),
          supabase.from("yatra_cards").select("confirmed_count").eq("id", id).maybeSingle(),
          supabase.from("organiser_yatra_galleries").select("status").eq("yatra_id", id).maybeSingle(),
          supabase
            .from("organiser_yatra_photos")
            .select("id", { count: "exact", head: true })
            .eq("yatra_id", id),
        ]);
      if (yErr) throw yErr;
      setYatra((yData as YatraDetail | null) ?? null);
      setConfirmedCount(Number((cardData as { confirmed_count?: number } | null)?.confirmed_count ?? 0));
      setGalleryStatus((galData as { status?: string } | null)?.status ?? null);
      setPhotoCount(pCount ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Yatra.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function lifecycle(next: "registration_closed" | "cancelled" | "completed" | "draft") {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("set_yatra_lifecycle", { p_yatra_id: id, p_status: next });
      await load();
      setMessage(`Yatra marked ${next.replace(/_/g, " ")}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  function confirmLifecycle(
    next: "registration_closed" | "cancelled" | "completed",
    label: string,
    detail: string,
  ) {
    Alert.alert(label, detail, [
      { text: "Keep as is", style: "cancel" },
      {
        text: "Confirm",
        style: next === "cancelled" ? "destructive" : "default",
        onPress: () => void lifecycle(next),
      },
    ]);
  }

  const isCompleted = yatra?.status === "completed";
  const badge = yatra ? statusStyle(yatra.status) : null;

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
          {loading ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading Yatra...</Text>
            </View>
          ) : !yatra ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateSub}>Yatra not found.</Text>
            </View>
          ) : (
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                {badge ? (
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                      {yatra.status.replace(/_/g, " ")}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.datePill}>
                  <Calendar size={12} color={homeTheme.colors.SECONDARY_TEXT} strokeWidth={2} />
                  <Text style={styles.datePillText}>
                    {yatra.departure_date} → {yatra.return_date}
                  </Text>
                </View>
              </View>

              <Text style={styles.yatraTitle}>{yatra.name}</Text>

              <View style={styles.metricsRow}>
                <View style={styles.metricTile}>
                  <View style={styles.metricIcon}>
                    <Users size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View>
                    <Text style={styles.metricValue}>
                      {confirmedCount} / {yatra.total_seats}
                    </Text>
                    <Text style={styles.metricLabel}>Seats confirmed</Text>
                  </View>
                </View>

                <View style={styles.metricTile}>
                  <View style={styles.metricIcon}>
                    <IndianRupee size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View>
                    <Text style={styles.metricValue}>
                      ₹{Number(yatra.package_price).toLocaleString("en-IN")}
                    </Text>
                    <Text style={styles.metricLabel}>Package price</Text>
                  </View>
                </View>
              </View>
            </View>
          )}
        </LinearGradient>

        <View style={styles.body}>
          {message ? (
            <View style={styles.successBox}>
              <CheckCircle2 size={16} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
              <Text style={styles.successText}>{message}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {!loading && yatra ? (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Manage Yatra</Text>

                <Pressable
                  onPress={() => router.push({ pathname: "/organiser/yatra/edit", params: { id } })}
                  style={({ pressed }) => [styles.menuRow, styles.menuRowPrimary, pressed && { opacity: 0.9 }]}
                >
                  <View style={[styles.menuIconBox, styles.menuIconPrimary]}>
                    <FileEdit size={17} color={homeTheme.colors.WHITE} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitlePrimary}>Edit Yatra & itinerary</Text>
                    <Text style={styles.menuSubPrimary}>Route, dates, pricing, cover & UPI QR</Text>
                  </View>
                  <ChevronRight size={18} color={homeTheme.colors.WHITE} />
                </Pressable>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/organiser/interests/[yatraId]", params: { yatraId: id } })
                  }
                  style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.menuIconBox}>
                    <UserCheck size={17} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>Interested users</Text>
                    <Text style={styles.menuSub}>Review, approve or reject interest requests</Text>
                  </View>
                  <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                </Pressable>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/organiser/payments/[yatraId]", params: { yatraId: id } })
                  }
                  style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.menuIconBox}>
                    <CreditCard size={17} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>Payments</Text>
                    <Text style={styles.menuSub}>Verify payment proofs and track receipts</Text>
                  </View>
                  <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                </Pressable>

                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/organiser/participants/[yatraId]",
                      params: { yatraId: id },
                    })
                  }
                  style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.menuIconBox}>
                    <Users size={17} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>Confirmed participants & group</Text>
                    <Text style={styles.menuSub}>Emergency contacts, notes & group chat access</Text>
                  </View>
                  <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                </Pressable>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/organiser/gallery/[yatraId]", params: { yatraId: id } })
                  }
                  style={({ pressed }) => [
                    styles.menuRow,
                    styles.menuRowLast,
                    isCompleted && styles.menuRowHighlight,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={styles.menuIconBox}>
                    <Camera size={17} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>
                      {isCompleted
                        ? `Post-Yatra photos (${photoCount}/10 · ${galleryStatus ?? "draft"})`
                        : "Post-Yatra photos"}
                    </Text>
                    <Text style={styles.menuSub}>
                      {isCompleted
                        ? "Upload and publish memories to your public profile"
                        : "Unlocks after Yatra is marked completed"}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={homeTheme.colors.SECONDARY_TEXT} />
                </Pressable>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Lifecycle & Visibility</Text>
                <View style={styles.actionStack}>
                  {yatra.status === "published" ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        confirmLifecycle(
                          "registration_closed",
                          "Close registration?",
                          "New travellers will not be able to submit interest requests.",
                        )
                      }
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        pressed && { opacity: 0.85 },
                        busy && { opacity: 0.6 },
                      ]}
                    >
                      <Lock size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                      <Text style={styles.secondaryBtnText}>Close registration</Text>
                    </Pressable>
                  ) : null}

                  {yatra.status !== "completed" && yatra.status !== "cancelled" ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        confirmLifecycle(
                          "completed",
                          "Mark Yatra completed?",
                          "Once completed, eligible travellers can review and you can upload up to 10 post-Yatra photos.",
                        )
                      }
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        pressed && { opacity: 0.85 },
                        busy && { opacity: 0.6 },
                      ]}
                    >
                      <CheckCircle2
                        size={15}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                        strokeWidth={2.2}
                      />
                      <Text style={styles.secondaryBtnText}>Mark completed</Text>
                    </Pressable>
                  ) : null}

                  {yatra.status !== "cancelled" && yatra.status !== "completed" ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        confirmLifecycle(
                          "cancelled",
                          "Cancel this Yatra?",
                          "Confirmed participants will be notified and refunds may be required.",
                        )
                      }
                      style={({ pressed }) => [
                        styles.dangerBtn,
                        pressed && { opacity: 0.85 },
                        busy && { opacity: 0.6 },
                      ]}
                    >
                      <XCircle size={15} color="#B4233C" strokeWidth={2.2} />
                      <Text style={styles.dangerBtnText}>Cancel Yatra</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => router.push({ pathname: "/yatra/[id]", params: { id } })}
                    style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
                  >
                    <ExternalLink
                      size={15}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                      strokeWidth={2.2}
                    />
                    <Text style={styles.secondaryBtnText}>View public page</Text>
                  </Pressable>
                </View>
              </View>

              <YatraDataRetentionCard yatra={yatra} />
            </>
          ) : null}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/yatras");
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
  },
  heroCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    textTransform: "capitalize",
  },
  datePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  datePillText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  metricsRow: {
    flexDirection: "row",
    gap: 8,
  },
  metricTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValue: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  metricLabel: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 10.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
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
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#BDECD1",
  },
  successText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SUCCESS,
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
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 9,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: homeTheme.colors.DEEP_PURPLE,
    marginBottom: 2,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 11,
    borderRadius: 13,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  menuRowPrimary: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  menuRowHighlight: {
    backgroundColor: "#F6F2FC",
    borderColor: "#D8C8F6",
  },
  menuRowLast: {},
  menuIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  menuIconPrimary: {
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  menuTitlePrimary: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  menuSubPrimary: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    color: "rgba(255,255,255,0.85)",
  },
  menuTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  menuSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 1,
  },
  actionStack: {
    gap: 8,
  },
  secondaryBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#E0D4F7",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dangerBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: "#FFF1F3",
    borderWidth: 1,
    borderColor: "#F9CCD6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  dangerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: "#B4233C",
  },
});
