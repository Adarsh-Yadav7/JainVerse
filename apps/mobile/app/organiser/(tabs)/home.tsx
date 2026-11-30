import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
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
import { APPROVAL_COPY } from "@jain-yatra/shared";
import { Button, Card, Muted, Pill } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type DashboardStats = {
  yatras: number;
  upcoming: number;
  completed: number;
  interested: number;
  approved: number;
  confirmed: number;
  seats_remaining: number;
  collected: number;
  refunds_pending: number;
};

type ActivityItem = {
  id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
};

type DraftSummary = {
  draftCount: number;
  failedPayments: number;
};

export default function OrganiserHome() {
  const { profile } = useSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [extra, setExtra] = useState<DraftSummary>({ draftCount: 0, failedPayments: 0 });
  const [recent, setRecent] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [dash, draftsRes, alertsRes] = await Promise.all([
        rpc<DashboardStats>("organiser_dashboard"),
        profile?.organiserId
          ? supabase
              .from("yatras")
              .select("id", { count: "exact", head: true })
              .eq("organiser_id", profile.organiserId)
              .eq("status", "draft")
          : Promise.resolve({ count: 0 }),
        supabase
          .from("notifications")
          .select("id, title, body, category, created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);
      setStats(dash);
      setExtra((prev) => ({ ...prev, draftCount: draftsRes.count ?? 0 }));
      setRecent((alertsRes.data ?? []) as ActivityItem[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile?.organiserId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const metrics: { label: string; value: string; accent?: boolean }[] = stats
    ? [
        { label: "Total Yatras", value: String(stats.yatras) },
        { label: "Upcoming", value: String(stats.upcoming) },
        { label: "Drafts", value: String(extra.draftCount) },
        { label: "Completed", value: String(stats.completed) },
        { label: "Interested requests", value: String(stats.interested) },
        { label: "Approved (unpaid)", value: String(stats.approved) },
        { label: "Confirmed seats", value: String(stats.confirmed), accent: true },
        { label: "Seats open", value: String(stats.seats_remaining) },
        { label: "Collected", value: `₹${Number(stats.collected).toLocaleString("en-IN")}`, accent: true },
        { label: "Refunds pending", value: String(stats.refunds_pending) },
      ]
    : [];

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
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>JainVerse Organiser</Text>
            <Text style={styles.title}>{profile?.fullName || "Dashboard"}</Text>
          </View>
          <Pressable onPress={() => router.push("/organiser/alerts")} style={styles.alertsBtn}>
            <Text style={styles.alertsBtnText}>Alerts</Text>
          </Pressable>
        </View>

        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{APPROVAL_COPY}</Text>
        </View>

        <View style={styles.actionsRow}>
          <View style={{ flex: 1 }}>
            <Button label="Create a Yatra" onPress={() => router.push("/organiser/yatra/edit")} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Manage Yatras" tone="ghost" onPress={() => router.push("/organiser/yatras")} />
          </View>
        </View>

        {loading && !stats ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading organiser metrics…</Muted>
          </Card>
        ) : error ? (
          <Card>
            <Text style={styles.errorTitle}>Could not load metrics</Text>
            <Muted>{error}</Muted>
            <Button label="Try again" tone="ghost" onPress={() => void load()} />
          </Card>
        ) : (
          <View style={styles.grid}>
            {metrics.map((item) => (
              <View key={item.label} style={[styles.metricCard, item.accent && styles.metricAccent]}>
                <Text style={styles.metricLabel}>{item.label}</Text>
                <Text style={[styles.metricValue, item.accent && styles.metricValueAccent]}>
                  {item.value}
                </Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <Pressable onPress={() => router.push("/organiser/alerts")}>
            <Text style={styles.viewAll}>See all →</Text>
          </Pressable>
        </View>

        {recent.length === 0 ? (
          <Card>
            <Muted>New interest requests, payments, and moderation updates will appear here.</Muted>
          </Card>
        ) : (
          recent.map((item) => (
            <Card key={item.id}>
              <View style={styles.activityTop}>
                <Pill label={item.category} />
                <Text style={styles.dateText}>{item.created_at.slice(0, 10)}</Text>
              </View>
              <Text style={styles.activityTitle}>{item.title}</Text>
              <Muted>{item.body}</Muted>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  kicker: { fontSize: 12, fontWeight: "700", color: colors.purple, textTransform: "uppercase", letterSpacing: 0.6 },
  title: { fontSize: 26, fontWeight: "700", color: colors.ink, marginTop: 2 },
  alertsBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  alertsBtnText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  noticeBanner: {
    backgroundColor: colors.purpleSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  noticeText: { color: colors.purpleDark, fontSize: 13, lineHeight: 18, fontWeight: "500" },
  actionsRow: { flexDirection: "row", gap: 10 },
  errorTitle: { fontSize: 15, fontWeight: "700", color: colors.danger },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metricCard: {
    width: "48.4%",
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  metricAccent: { backgroundColor: colors.bgSoft, borderColor: colors.purpleSoft },
  metricLabel: { fontSize: 12.5, color: colors.muted, fontWeight: "600" },
  metricValue: { fontSize: 22, fontWeight: "700", color: colors.ink },
  metricValueAccent: { color: colors.purpleDark },
  sectionHeader: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { fontSize: 17, fontWeight: "700", color: colors.ink },
  viewAll: { fontSize: 13, fontWeight: "700", color: colors.purple },
  activityTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dateText: { fontSize: 12, color: colors.muted },
  activityTitle: { fontSize: 14, fontWeight: "700", color: colors.ink },
});
