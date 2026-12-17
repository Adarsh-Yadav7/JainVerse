import {
  canOrganiserManageInterests,
  computeEffectiveYatraStatus,
} from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Flag,
  Search,
  Send,
  UserCheck,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReportTravellerModal } from "@/src/components/ReportTravellerModal";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Interest = {
  id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  age_years: number | null;
  home_city: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  outside_age_range: boolean;
  past_yatra_count: number;
};

const STATUS_FILTERS = [
  "all",
  "submitted",
  "approved",
  "confirmed",
  "waitlisted",
  "rejected",
] as const;

function badgeColors(status: string) {
  switch (status) {
    case "confirmed":
      return { bg: "#E8F7EF", fg: homeTheme.colors.SUCCESS };
    case "approved":
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
    case "waitlisted":
    case "submitted":
      return { bg: "#FEF7E6", fg: "#B45309" };
    case "rejected":
      return { bg: "#FFF1F3", fg: "#B4233C" };
    default:
      return { bg: "#F2EFF6", fg: homeTheme.colors.SECONDARY_TEXT };
  }
}

export default function InterestsScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Interest[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportByTraveller, setReportByTraveller] = useState<Record<string, string>>({});
  const [yatraMeta, setYatraMeta] = useState<{
    status: string;
    departure_date: string;
    return_date: string;
  } | null>(null);
  const [reportingTarget, setReportingTarget] = useState<{ id: string; name: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManageInterests = yatraMeta
    ? canOrganiserManageInterests(
        yatraMeta.status,
        yatraMeta.departure_date,
        yatraMeta.return_date,
      )
    : true;
  const effectiveStatus = yatraMeta
    ? computeEffectiveYatraStatus(
        yatraMeta.status,
        yatraMeta.departure_date,
        yatraMeta.return_date,
      )
    : null;

  const load = useCallback(async (isRefresh = false) => {
    if (!yatraId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: yatraId }).catch(() => undefined);
      const [data, reportsRes, yatraRes] = await Promise.all([
        rpc<Interest[]>("list_organiser_interests", { p_yatra_id: yatraId }),
        supabase
          .from("traveller_reports")
          .select("traveller_id, status")
          .eq("yatra_id", yatraId)
          .neq("status", "dismissed"),
        supabase
          .from("yatras")
          .select("status, departure_date, return_date")
          .eq("id", yatraId)
          .maybeSingle(),
      ]);
      setRows(data ?? []);
      setYatraMeta(
        (yatraRes.data as { status: string; departure_date: string; return_date: string } | null) ??
          null,
      );
      const reportMap: Record<string, string> = {};
      for (const r of (reportsRes.data ?? []) as { traveller_id: string; status: string }[]) {
        reportMap[r.traveller_id] = r.status;
      }
      setReportByTraveller(reportMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load interest requests.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [yatraId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    return rows
      .filter((row) => status === "all" || row.status === status)
      .filter((row) => !query || row.full_name.toLowerCase().includes(query.toLowerCase()))
      .filter((row) => !city || (row.home_city ?? "").toLowerCase().includes(city.toLowerCase()))
      .filter((row) => !minAge || (row.age_years ?? 0) >= Number(minAge))
      .filter((row) => !maxAge || (row.age_years ?? 999) <= Number(maxAge))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [rows, query, city, minAge, maxAge, status]);

  async function review(id: string, action: "approve" | "reject") {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await rpc("review_interest", { p_interest_id: id, p_action: action, p_reason: reason.trim() });
      setMessage(
        action === "approve"
          ? "Approved. They can now proceed to payment, though no seat is reserved until payment succeeds."
          : "Request rejected.",
      );
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update request.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmReject(row: Interest) {
    Alert.alert("Reject interest request?", `Reject ${row.full_name}'s request for this Yatra?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => void review(row.id, "reject") },
    ]);
  }

  async function invite(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await rpc("invite_waitlisted", { p_interest_id: id });
      setMessage("Waitlisted traveller invited to pay.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not invite.");
    } finally {
      setBusyId(null);
    }
  }

  function exportList() {
    const csv = ["name,phone,email,age,city,status,past_yatras"]
      .concat(
        visible.map((row) =>
          [
            row.full_name,
            row.phone ?? "",
            row.email ?? "",
            row.age_years ?? "",
            row.home_city ?? "",
            row.status,
            row.past_yatra_count,
          ].join(","),
        ),
      )
      .join("\n");
    void Share.share({ message: csv });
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
        keyboardShouldPersistTaps="handled"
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
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageTitle}>Interested Users</Text>
              <Text style={styles.pageSubtitle}>
                Date of birth stays private; you see calculated age only. Approval enables payment
                without reserving a seat.
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{visible.length} shown</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.filterCard}>
            <View style={styles.searchBar}>
              <Search size={16} color={homeTheme.colors.SECONDARY_TEXT} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search traveller name..."
                placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1.4, gap: 5 }}>
                <Text style={styles.fieldLabel}>City contains</Text>
                <TextInput
                  style={styles.input}
                  placeholder="City..."
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  value={city}
                  onChangeText={setCity}
                />
              </View>
              <View style={{ flex: 0.8, gap: 5 }}>
                <Text style={styles.fieldLabel}>Min age</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  value={minAge}
                  onChangeText={setMinAge}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 0.8, gap: 5 }}>
                <Text style={styles.fieldLabel}>Max age</Text>
                <TextInput
                  style={styles.input}
                  placeholder="99"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  value={maxAge}
                  onChangeText={setMaxAge}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={{ gap: 5 }}>
              <Text style={styles.fieldLabel}>Rejection reason (used if rejecting)</Text>
              <TextInput
                style={styles.input}
                value={reason}
                onChangeText={setReason}
                placeholder="Optional reason shown to traveller"
                placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              />
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.chipRow}
          >
            {STATUS_FILTERS.map((key) => {
              const active = status === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setStatus(key)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {key === "all" ? "All" : key}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={exportList}
            style={({ pressed }) => [styles.exportBtn, pressed && { opacity: 0.85 }]}
          >
            <Download size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
            <Text style={styles.exportBtnText}>Export filtered CSV</Text>
          </Pressable>

          {!canManageInterests ? (
            <View style={styles.warnBadge}>
              <AlertTriangle size={15} color="#92400E" strokeWidth={2.2} />
              <Text style={styles.warnBadgeText}>
                This Yatra is {effectiveStatus?.replace(/_/g, " ") ?? "no longer open"}. Interest
                requests and approvals are closed once a Yatra starts.
              </Text>
            </View>
          ) : null}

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

          {loading && rows.length === 0 ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading interest requests...</Text>
            </View>
          ) : visible.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <UserCheck size={22} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={1.8} />
              </View>
              <Text style={styles.stateTitle}>No matching interest requests</Text>
              <Text style={styles.stateSub}>
                Adjust filters or wait for travellers to express interest.
              </Text>
            </View>
          ) : (
            visible.map((row) => {
              const isBusy = busyId === row.id;
              const badge = badgeColors(row.status);
              return (
                <View key={row.id} style={styles.personCard}>
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.full_name}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: badge.fg }]}>{row.status}</Text>
                    </View>
                  </View>

                  <Text style={styles.metaText}>
                    Age {row.age_years ?? "—"} · {row.home_city || "No city"} · Past completed:{" "}
                    {row.past_yatra_count}
                  </Text>
                  <Text style={styles.metaText}>
                    {row.phone || "No phone"} · {row.email || "No email"} · Requested{" "}
                    {row.created_at.slice(0, 10)}
                  </Text>

                  {row.outside_age_range ? (
                    <View style={styles.warnBadge}>
                      <AlertTriangle size={13} color="#92400E" strokeWidth={2.2} />
                      <Text style={styles.warnBadgeText}>Outside published Yatra age range</Text>
                    </View>
                  ) : null}

                  {row.rejection_reason ? (
                    <Text style={styles.rejectionNote}>Rejection note: {row.rejection_reason}</Text>
                  ) : null}

                  {canManageInterests && row.status === "submitted" ? (
                    <View style={styles.actionRow}>
                      <Pressable
                        disabled={isBusy}
                        onPress={() => void review(row.id, "approve")}
                        style={({ pressed }) => [
                          styles.approveBtn,
                          pressed && { opacity: 0.9 },
                          isBusy && { opacity: 0.6 },
                        ]}
                      >
                        <CheckCircle2 size={15} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                        <Text style={styles.approveBtnText}>Approve</Text>
                      </Pressable>

                      <Pressable
                        disabled={isBusy}
                        onPress={() => confirmReject(row)}
                        style={({ pressed }) => [
                          styles.rejectBtn,
                          pressed && { opacity: 0.85 },
                          isBusy && { opacity: 0.6 },
                        ]}
                      >
                        <XCircle size={15} color="#B4233C" strokeWidth={2.2} />
                        <Text style={styles.rejectBtnText}>Reject</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {canManageInterests && row.status === "waitlisted" ? (
                    <Pressable
                      disabled={isBusy}
                      onPress={() => void invite(row.id)}
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        pressed && { opacity: 0.85 },
                        isBusy && { opacity: 0.6 },
                      ]}
                    >
                      <Send size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                      <Text style={styles.secondaryBtnText}>Invite to pay</Text>
                    </Pressable>
                  ) : null}

                  {reportByTraveller[row.user_id] ? (
                    <Text style={styles.reportedHint}>
                      Reported to Admin ({reportByTraveller[row.user_id].replace(/_/g, " ")})
                    </Text>
                  ) : (
                    <Pressable
                      onPress={() => setReportingTarget({ id: row.user_id, name: row.full_name })}
                      style={({ pressed }) => [styles.reportBtn, pressed && { opacity: 0.8 }]}
                    >
                      <Flag size={13} color={homeTheme.colors.SECONDARY_TEXT} strokeWidth={2} />
                      <Text style={styles.reportBtnText}>Report traveller</Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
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

      <ReportTravellerModal
        visible={Boolean(reportingTarget)}
        travellerId={reportingTarget?.id ?? null}
        travellerName={reportingTarget?.name ?? ""}
        yatraId={yatraId ?? ""}
        onCancel={() => setReportingTarget(null)}
        onSubmitted={(name) => {
          setReportingTarget(null);
          setMessage(`Report submitted for ${name}. Admin will review it.`);
          void load(true);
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
    paddingBottom: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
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
    marginTop: 2,
  },
  countPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  countPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  filterCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 9,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 11,
    minHeight: 40,
  },
  searchInput: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  twoCol: {
    flexDirection: "row",
    gap: 8,
  },
  fieldLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    lineHeight: 15,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
    textTransform: "capitalize",
  },
  chipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
  },
  exportBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  exportBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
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
  personCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  nameText: {
    flex: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    textTransform: "capitalize",
  },
  metaText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  warnBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  warnBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: "#92400E",
  },
  rejectionNote: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: "#B4233C",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  approveBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  approveBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
  },
  rejectBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: "#FFF1F3",
    borderWidth: 1,
    borderColor: "#F9CCD6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  rejectBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: "#B4233C",
  },
  secondaryBtn: {
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 2,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  reportedHint: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
  },
  reportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    marginTop: 2,
  },
  reportBtnText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
