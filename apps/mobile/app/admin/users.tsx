import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

type UserRow = {
  id: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  home_city: string | null;
  age_years: number | null;
};

export default function AdminUsers() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setRows((await rpc<UserRow[]>("admin_list_users")) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.toLowerCase();
    const c = city.toLowerCase();
    return rows.filter((row) => {
      const text = `${row.full_name} ${row.phone ?? ""}`.toLowerCase();
      return text.includes(q) && (!c || (row.home_city ?? "").toLowerCase().includes(c));
    });
  }, [rows, query, city]);

  function confirmToggle(row: UserRow) {
    Alert.alert(
      row.is_active ? "Suspend traveller?" : "Restore traveller?",
      row.is_active
        ? `Suspend ${row.full_name || "this account"}? They will not be able to log in.`
        : `Restore access for ${row.full_name || "this account"}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: row.is_active ? "Suspend" : "Restore",
          style: row.is_active ? "destructive" : "default",
          onPress: () => void toggleActive(row),
        },
      ],
    );
  }

  async function toggleActive(row: UserRow) {
    setBusyId(row.id);
    setError(null);
    try {
      await rpc("admin_set_user_active", { p_user_id: row.id, p_active: !row.is_active });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update user.");
    } finally {
      setBusyId(null);
    }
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
          <Text style={styles.countText}>{visible.length} travellers</Text>
        </View>

        <Title>Travellers</Title>
        <Field label="Name or mobile" value={query} onChangeText={setQuery} />
        <Field label="City" value={city} onChangeText={setCity} />
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading travellers…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Muted>No matching traveller accounts.</Muted>
          </Card>
        ) : (
          visible.map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.nameText}>{row.full_name || "Unnamed"}</Text>
                <Pill label={row.is_active ? "Active" : "Suspended"} />
              </View>
              <Muted>
                {row.phone || "No phone"} · {row.home_city || "No city"} · Age {row.age_years ?? "—"} · Joined{" "}
                {row.created_at.slice(0, 10)}
              </Muted>
              <Button
                label={row.is_active ? "Suspend" : "Restore"}
                tone={row.is_active ? "danger" : "ghost"}
                busy={busyId === row.id}
                onPress={() => confirmToggle(row)}
              />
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
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countText: { fontSize: 13, fontWeight: "700", color: colors.muted },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
});
