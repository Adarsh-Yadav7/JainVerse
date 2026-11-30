import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { ReasonModal } from "@/src/components/ReasonModal";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type UserRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  account_status: string;
  blocked_reason: string | null;
  created_at: string;
  home_city: string | null;
  age_years: number | null;
  profile_complete: boolean;
  booking_count: number;
  complaint_count: number;
};

type UserFilter = "all" | "active" | "blocked";

export default function AdminUsers() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [blockingUser, setBlockingUser] = useState<UserRow | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setRows((await rpc<UserRow[]>("admin_list_users")) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load travellers.");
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
    const c = city.trim().toLowerCase();
    return rows.filter((row) => {
      const text = `${row.full_name} ${row.phone ?? ""} ${row.home_city ?? ""}`.toLowerCase();
      const qOk = !q || text.includes(q);
      const cOk = !c || (row.home_city ?? "").toLowerCase().includes(c);
      const active = row.is_active && row.account_status === "active";
      const fOk =
        filter === "all" ||
        (filter === "active" && active) ||
        (filter === "blocked" && !active);
      return qOk && cOk && fOk;
    });
  }, [rows, query, city, filter]);

  async function handleBlock(reason: string) {
    if (!blockingUser) return;
    setBusyId(blockingUser.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_user_block", {
        p_user_id: blockingUser.id,
        p_blocked: true,
        p_reason: reason,
      });
      setMessage(`Blocked ${blockingUser.full_name || "traveller"}.`);
      setBlockingUser(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block traveller.");
    } finally {
      setBusyId(null);
    }
  }

  function promptUnblock(row: UserRow) {
    Alert.alert("Unblock traveller?", `Restore account access for ${row.full_name || "this traveller"}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unblock",
        onPress: () =>
          void (async () => {
            setBusyId(row.id);
            setError(null);
            setMessage(null);
            try {
              await rpc("admin_set_user_block", { p_user_id: row.id, p_blocked: false, p_reason: null });
              setMessage(`Unblocked ${row.full_name || "traveller"}.`);
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unblock traveller.");
            } finally {
              setBusyId(null);
            }
          })(),
      },
    ]);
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
        <Field label="Search name, mobile, or city" value={query} onChangeText={setQuery} />
        <Field label="Filter by city" value={city} onChangeText={setCity} />

        <View style={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["active", "Active"],
              ["blocked", "Blocked / suspended"],
            ] as [UserFilter, string][]
          ).map(([key, label]) => {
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
        </View>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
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
          visible.map((row) => {
            const active = row.is_active && row.account_status === "active";
            return (
              <Card key={row.id}>
                <Pressable
                  onPress={() => router.push({ pathname: "/admin/traveller/[id]", params: { id: row.id } })}
                  style={{ gap: 6 }}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.full_name || "Unnamed"}</Text>
                    <Pill label={active ? "Active" : row.account_status} />
                  </View>
                  <Muted>
                    {row.phone || "No phone"} · {row.home_city || "No city"} · Age {row.age_years ?? "—"}
                  </Muted>
                  <Muted>
                    {row.booking_count ?? 0} bookings · {row.complaint_count ?? 0} complaints ·{" "}
                    {row.profile_complete ? "Profile complete" : "Incomplete"} · Joined {row.created_at.slice(0, 10)}
                  </Muted>
                  {row.blocked_reason ? <Muted>Block reason: {row.blocked_reason}</Muted> : null}
                </Pressable>

                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Profile & bookings →"
                      tone="ghost"
                      onPress={() => router.push({ pathname: "/admin/traveller/[id]", params: { id: row.id } })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    {active ? (
                      <Button
                        label="Block"
                        tone="danger"
                        busy={busyId === row.id}
                        onPress={() => setBlockingUser(row)}
                      />
                    ) : (
                      <Button
                        label="Unblock"
                        tone="ghost"
                        busy={busyId === row.id}
                        onPress={() => promptUnblock(row)}
                      />
                    )}
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <ReasonModal
        visible={Boolean(blockingUser)}
        title={`Block ${blockingUser?.full_name || "traveller"}?`}
        subtitle="Blocking prevents login, new interest requests, and bookings. Existing bookings and payments remain preserved."
        label="Blocking reason *"
        placeholder="State the reason for blocking..."
        confirmLabel="Block traveller"
        busy={Boolean(blockingUser && busyId === blockingUser.id)}
        onCancel={() => setBlockingUser(null)}
        onConfirm={(reason) => void handleBlock(reason)}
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
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  actionRow: { flexDirection: "row", gap: 8 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
