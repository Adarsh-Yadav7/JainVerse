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
import { OrganiserNotificationBell } from "@/src/components/OrganiserNotificationBell";
import { Button, Card, Muted, Pill, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type YatraRow = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
  package_price: number;
};

type FilterKey = "all" | "published" | "draft" | "completed" | "cancelled";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export default function OrganiserYatras() {
  const { profile } = useSession();
  const [rows, setRows] = useState<YatraRow[]>([]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile?.organiserId) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("yatras")
        .select("id, name, status, departure_date, return_date, total_seats, package_price")
        .eq("organiser_id", profile.organiserId)
        .order("departure_date", { ascending: false });
      if (qErr) throw qErr;
      setRows((data ?? []) as YatraRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Yatras.");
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

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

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
          <Title>Your yatras</Title>
          <OrganiserNotificationBell />
        </View>
        <Button label="Create new yatra" onPress={() => router.push("/organiser/yatra/edit")} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading your Yatras…</Muted>
          </Card>
        ) : error ? (
          <Card>
            <Muted>{error}</Muted>
            <Button label="Try again" tone="ghost" onPress={() => void load()} />
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>
              {rows.length === 0 ? "No Yatras created yet" : "No Yatras match this filter"}
            </Text>
            <Muted>
              {rows.length === 0
                ? "Create your first draft Yatra to publish it to travellers."
                : "Try selecting All or create a new Yatra."}
            </Muted>
          </Card>
        ) : (
          visible.map((row) => (
            <Pressable
              key={row.id}
              onPress={() => router.push({ pathname: "/organiser/yatra/[id]", params: { id: row.id } })}
            >
              <Card>
                <View style={styles.cardTop}>
                  <Text style={styles.yatraTitle}>{row.name}</Text>
                  <Pill label={row.status} />
                </View>
                <Muted>
                  {row.departure_date} → {row.return_date} · {row.total_seats} seats · ₹
                  {Number(row.package_price).toLocaleString("en-IN")}
                </Muted>
                {row.status === "completed" ? (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push({ pathname: "/organiser/gallery/[yatraId]", params: { yatraId: row.id } });
                    }}
                    style={styles.photoLink}
                  >
                    <Text style={styles.photoLinkText}>Manage post-Yatra photos →</Text>
                  </Pressable>
                ) : null}
              </Card>
            </Pressable>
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
  filterRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  yatraTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  photoLink: { marginTop: 4, alignSelf: "flex-start" },
  photoLinkText: { fontSize: 13, fontWeight: "700", color: colors.purple },
});
