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
import { Button, Card, Muted } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type AdminStats = Record<string, number>;

const ADMIN_SECTIONS: { title: string; subtitle: string; route: string }[] = [
  { title: "Organisers", subtitle: "Verify, edit, block/unblock, inspect Yatras", route: "/admin/organisers" },
  { title: "Travellers", subtitle: "Profiles, booking history, block/unblock", route: "/admin/users" },
  { title: "Yatras", subtitle: "Hide, unpublish, republish, cancel", route: "/admin/yatras" },
  { title: "Payments", subtitle: "Collections, organiser totals, refunds, CSV", route: "/admin/payments" },
  {
    title: "Traveller Reports",
    subtitle: "Organiser reports, history & traveller blocking",
    route: "/admin/reports",
  },
  {
    title: "Complaints & Moderation",
    subtitle: "Complaints, photo galleries & review moderation",
    route: "/admin/complaints",
  },
  { title: "Audit Logs", subtitle: "Immutable Admin action trail", route: "/admin/audit-logs" },
  { title: "Settings", subtitle: "Support, policies, fees, lists & OTP", route: "/admin/settings" },
];

export default function AdminHome() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<AdminStats>("admin_dashboard");
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load admin dashboard.");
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

  const metrics: { label: string; value: string; accent?: boolean }[] = stats
    ? [
        { label: "Registered travellers", value: String(stats.travellers ?? stats.users ?? 0) },
        { label: "Active travellers", value: String(stats.active_travellers ?? stats.active_users ?? 0) },
        { label: "Organisers", value: String(stats.organisers ?? 0) },
        { label: "Published Yatras", value: String(stats.published ?? 0) },
        { label: "Upcoming Yatras", value: String(stats.upcoming ?? 0) },
        { label: "Completed Yatras", value: String(stats.completed ?? 0) },
        { label: "Confirmed bookings", value: String(stats.bookings ?? 0), accent: true },
        { label: "Successful payments", value: String(stats.payments ?? 0) },
        {
          label: "Gross collected",
          value: `₹${Number(stats.collected ?? 0).toLocaleString("en-IN")}`,
          accent: true,
        },
        {
          label: "Platform revenue",
          value: `₹${Number(stats.platform_revenue ?? 0).toLocaleString("en-IN")}`,
        },
        { label: "Cancellations", value: String(stats.cancellations ?? 0) },
        { label: "Refunds", value: String(stats.refunds ?? 0) },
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
        <View>
          <Text style={styles.kicker}>JainVerse Admin</Text>
          <Text style={styles.title}>Platform overview</Text>
          <Muted>Only authorised Admins can provision organisers, moderate content, and manage accounts.</Muted>
        </View>

        <View style={styles.actionsRow}>
          <View style={{ flex: 1 }}>
            <Button label="Create organiser" onPress={() => router.push("/admin/organiser-form")} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Audit logs" tone="ghost" onPress={() => router.push("/admin/audit-logs")} />
          </View>
        </View>

        {loading && !stats ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading platform metrics…</Muted>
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

        <Text style={styles.sectionTitle}>Admin sections</Text>
        <View style={styles.sectionList}>
          {ADMIN_SECTIONS.map((sec) => (
            <Pressable
              key={sec.route}
              onPress={() => router.push(sec.route as never)}
              style={styles.sectionCard}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.secTitle}>{sec.title}</Text>
                <Text style={styles.secSub}>{sec.subtitle}</Text>
              </View>
              <Text style={styles.arrow}>→</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  kicker: { fontSize: 12, fontWeight: "700", color: colors.purple, textTransform: "uppercase", letterSpacing: 0.6 },
  title: { fontSize: 26, fontWeight: "700", color: colors.ink, marginTop: 2 },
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
  metricValue: { fontSize: 21, fontWeight: "700", color: colors.ink },
  metricValueAccent: { color: colors.purpleDark },
  sectionTitle: { fontSize: 17, fontWeight: "700", color: colors.ink, marginTop: 6 },
  sectionList: { gap: 8 },
  sectionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  secTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  secSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  arrow: { fontSize: 16, fontWeight: "700", color: colors.purple },
});
