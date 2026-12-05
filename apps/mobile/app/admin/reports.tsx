import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type ReportStatusFilter = "all" | "pending" | "reviewed" | "action_taken" | "dismissed";

type TravellerReportRow = {
  id: string;
  traveller_id: string;
  traveller_name: string;
  traveller_phone: string | null;
  traveller_city: string | null;
  traveller_is_active: boolean;
  traveller_account_status: string;
  organiser_id: string;
  organiser_name: string;
  yatra_id: string;
  yatra_name: string;
  reason: string;
  description: string | null;
  status: "pending" | "reviewed" | "action_taken" | "dismissed";
  admin_notes: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
  traveller_report_count: number;
};

const FILTERS: [ReportStatusFilter, string][] = [
  ["all", "All"],
  ["pending", "Pending"],
  ["reviewed", "Reviewed"],
  ["action_taken", "Action Taken"],
  ["dismissed", "Dismissed"],
];

export default function AdminTravellerReportsScreen() {
  const [rows, setRows] = useState<TravellerReportRow[]>([]);
  const [filter, setFilter] = useState<ReportStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<TravellerReportRow[]>("admin_list_traveller_reports", { p_status: null });
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load traveller reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const statusOk = filter === "all" || r.status === filter;
      const queryOk =
        !q ||
        [
          r.traveller_name,
          r.traveller_phone ?? "",
          r.traveller_city ?? "",
          r.organiser_name,
          r.yatra_name,
          r.reason,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return statusOk && queryOk;
    });
  }, [rows, filter, query]);

  const pendingCount = rows.filter((r) => r.status === "pending").length;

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
          <Text style={styles.countText}>
            {pendingCount} pending · {rows.length} total
          </Text>
        </View>

        <Title>Traveller Reports</Title>
        <Muted>
          Review organiser reports against travellers. Only Admin can block or unblock traveller accounts.
        </Muted>

        <Card>
          <Field
            label="Search reports"
            value={query}
            onChangeText={setQuery}
            placeholder="Traveller, phone, organiser, Yatra, or reason..."
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {FILTERS.map(([key, label]) => {
              const active = filter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setFilter(key)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Card>

        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading traveller reports…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No matching traveller reports</Text>
            <Muted>Reports submitted by organisers on Interested Users or Participants will appear here.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const travellerBlocked =
              !row.traveller_is_active || row.traveller_account_status !== "active";
            return (
              <Pressable
                key={row.id}
                onPress={() => router.push({ pathname: "/admin/report/[id]", params: { id: row.id } })}
              >
                <Card>
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.traveller_name}</Text>
                    <View style={styles.pillsRow}>
                      <Pill label={row.status} />
                      <Pill label={travellerBlocked ? "Blocked" : "Active"} />
                    </View>
                  </View>
                  <Text style={styles.reasonText}>{row.reason}</Text>
                  <Muted>
                    Reported by {row.organiser_name} · Yatra: {row.yatra_name}
                  </Muted>
                  <Muted>
                    {row.traveller_phone || "No phone"} · {row.traveller_city || "No city"} ·{" "}
                    {row.traveller_report_count}{" "}
                    {row.traveller_report_count === 1 ? "report" : "reports"} ·{" "}
                    {row.created_at.slice(0, 10)}
                  </Muted>
                  {row.description ? (
                    <Muted>{row.description}</Muted>
                  ) : null}
                  <Text style={styles.openLink}>Review & manage block →</Text>
                </Card>
              </Pressable>
            );
          })
        )}

        {error ? <Button label="Retry" tone="ghost" onPress={() => void load()} /> : null}
      </ScrollView>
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
  chipRow: { gap: 8, paddingTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  pillsRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  reasonText: { fontSize: 14, fontWeight: "700", color: colors.danger },
  openLink: { fontSize: 13, fontWeight: "700", color: colors.purple, marginTop: 2 },
});

