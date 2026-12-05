import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ReportTravellerModal } from "@/src/components/ReportTravellerModal";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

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

const STATUS_FILTERS = ["all", "submitted", "approved", "confirmed", "waitlisted", "rejected"] as const;

export default function InterestsScreen() {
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
  const [reportingTarget, setReportingTarget] = useState<{ id: string; name: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!yatraId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [data, reportsRes] = await Promise.all([
        rpc<Interest[]>("list_organiser_interests", { p_yatra_id: yatraId }),
        supabase
          .from("traveller_reports")
          .select("traveller_id, status")
          .eq("yatra_id", yatraId)
          .neq("status", "dismissed"),
      ]);
      setRows(data ?? []);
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
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.countText}>{visible.length} shown</Text>
        </View>

        <Title>Interested users</Title>
        <Muted>
          Date of birth stays private; you see calculated age only. Organiser approval allows payment without reserving a seat.
        </Muted>

        <Card>
          <Field label="Search name" value={query} onChangeText={setQuery} />
          <Field label="City contains" value={city} onChangeText={setCity} />
          <View style={styles.ageRow}>
            <View style={{ flex: 1 }}>
              <Field label="Min age" value={minAge} onChangeText={setMinAge} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Max age" value={maxAge} onChangeText={setMaxAge} keyboardType="numeric" />
            </View>
          </View>
          <Field
            label="Rejection reason (used if rejecting)"
            value={reason}
            onChangeText={setReason}
            placeholder="Optional reason shown to traveller"
          />
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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

        <Button label="Export filtered CSV" tone="ghost" onPress={exportList} />

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading interest requests…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No matching interest requests</Text>
            <Muted>Adjust filters or wait for travellers to express interest.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            return (
              <Card key={row.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.nameText}>{row.full_name}</Text>
                  <Pill label={row.status} />
                </View>
                <Muted>
                  Age {row.age_years ?? "—"} · {row.home_city || "No city"} · Past completed: {row.past_yatra_count}
                </Muted>
                <Muted>
                  {row.phone || "No phone"} · {row.email || "No email"} · Requested {row.created_at.slice(0, 10)}
                </Muted>
                {row.outside_age_range ? (
                  <View style={styles.warnBadge}>
                    <Text style={styles.warnBadgeText}>Outside published Yatra age range</Text>
                  </View>
                ) : null}
                {row.rejection_reason ? <Muted>Rejection note: {row.rejection_reason}</Muted> : null}
                {row.status === "submitted" ? (
                  <View style={styles.actionRow}>
                    <View style={{ flex: 1 }}>
                      <Button label="Approve" busy={isBusy} onPress={() => void review(row.id, "approve")} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button label="Reject" tone="danger" busy={isBusy} onPress={() => confirmReject(row)} />
                    </View>
                  </View>
                ) : null}
                {row.status === "waitlisted" ? (
                  <Button label="Invite to pay" tone="ghost" busy={isBusy} onPress={() => void invite(row.id)} />
                ) : null}
                {reportByTraveller[row.user_id] ? (
                  <Muted>Reported to Admin ({reportByTraveller[row.user_id].replace(/_/g, " ")})</Muted>
                ) : (
                  <Button
                    label="Report traveller"
                    tone="ghost"
                    onPress={() => setReportingTarget({ id: row.user_id, name: row.full_name })}
                  />
                )}
              </Card>
            );
          })
        )}
      </ScrollView>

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countText: { fontSize: 13, fontWeight: "700", color: colors.muted },
  ageRow: { flexDirection: "row", gap: 10 },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink, textTransform: "capitalize" },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  warnBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  warnBadgeText: { fontSize: 12, fontWeight: "700", color: "#92400E" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
