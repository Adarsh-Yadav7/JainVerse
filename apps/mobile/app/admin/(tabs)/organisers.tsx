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

type Organiser = {
  id: string;
  organiser_name: string;
  email: string | null;
  mobile: string | null;
  city_name: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  verification_status: string;
  account_status: string;
  blocked_reason: string | null;
  is_featured: boolean;
  admin_notes: string | null;
  yatra_count: number;
  average_rating: number;
  review_count: number;
  open_complaints_count: number;
};

type OrgFilter = "all" | "verified" | "unverified" | "blocked";

export default function AdminOrganisers() {
  const [rows, setRows] = useState<Organiser[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrgFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [blockingOrg, setBlockingOrg] = useState<Organiser | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<Organiser[]>("admin_list_organisers");
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organisers.");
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
    return rows.filter((row) => {
      const qOk =
        !q ||
        row.organiser_name.toLowerCase().includes(q) ||
        (row.email ?? "").toLowerCase().includes(q) ||
        (row.mobile ?? "").toLowerCase().includes(q) ||
        (row.city_name ?? "").toLowerCase().includes(q);
      const fOk =
        filter === "all" ||
        (filter === "verified" && row.verification_status === "verified") ||
        (filter === "unverified" && row.verification_status !== "verified") ||
        (filter === "blocked" && row.account_status !== "active");
      return qOk && fOk;
    });
  }, [rows, query, filter]);

  async function toggleVerify(row: Organiser, next: "verified" | "revoked") {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_update_organiser", {
        p_id: row.id,
        p_verification: next,
        p_account_status: row.account_status,
        p_featured: row.is_featured,
        p_notes: row.admin_notes,
        p_reason: next === "verified" ? "Verified by admin" : "Verification revoked by admin",
      });
      setMessage(`${row.organiser_name} ${next === "verified" ? "verified" : "verification revoked"}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update verification.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmBlock(reason: string) {
    if (!blockingOrg) return;
    setBusyId(blockingOrg.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_organiser_block", {
        p_id: blockingOrg.id,
        p_blocked: true,
        p_reason: reason,
      });
      setMessage(`Blocked ${blockingOrg.organiser_name}. Existing bookings and Yatras preserved.`);
      setBlockingOrg(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block organiser.");
    } finally {
      setBusyId(null);
    }
  }

  function promptUnblock(row: Organiser) {
    Alert.alert("Unblock organiser?", `Restore access for ${row.organiser_name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unblock",
        onPress: () =>
          void (async () => {
            setBusyId(row.id);
            setError(null);
            setMessage(null);
            try {
              await rpc("admin_set_organiser_block", {
                p_id: row.id,
                p_blocked: false,
                p_reason: null,
              });
              setMessage(`Unblocked ${row.organiser_name}.`);
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unblock organiser.");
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
        <Title>Organisers</Title>
        <Button label="Create organiser" onPress={() => router.push("/admin/organiser-form")} />

        <Field
          label="Search name, email, mobile, or city"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["verified", "Verified"],
              ["unverified", "Unverified / revoked"],
              ["blocked", "Blocked / suspended"],
            ] as [OrgFilter, string][]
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
        </ScrollView>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading organisers…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No organisers match</Text>
            <Muted>Create an organiser account or clear your filter.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            const isActive = row.account_status === "active";
            return (
              <Card key={row.id}>
                <Pressable
                  onPress={() => router.push({ pathname: "/admin/organiser/[id]", params: { id: row.id } })}
                  style={{ gap: 6 }}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.orgName}>{row.organiser_name}</Text>
                    <Pill label={row.verification_status} />
                  </View>
                  <Muted>
                    {row.city_name || "No city"} · {row.yatra_count ?? 0} Yatras ·{" "}
                    {row.review_count > 0
                      ? `${Number(row.average_rating ?? 0).toFixed(1)} ★ (${row.review_count})`
                      : "No reviews"}
                  </Muted>
                  <Muted>
                    {row.email || "No email"} · {row.mobile || "No mobile"}
                  </Muted>
                  <Muted>
                    UPI: {row.upi_id || "—"} · {row.upi_qr_path ? "QR uploaded" : "No QR"}
                    {row.open_complaints_count > 0 ? ` · ${row.open_complaints_count} open complaints` : ""}
                  </Muted>
                  {row.blocked_reason ? <Muted>Block reason: {row.blocked_reason}</Muted> : null}
                  <View style={styles.badgeRow}>
                    <Pill label={`Account: ${row.account_status}`} />
                    {row.is_featured ? <Pill label="Featured" /> : null}
                  </View>
                </Pressable>

                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    {row.verification_status !== "verified" ? (
                      <Button
                        label="Verify"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => void toggleVerify(row, "verified")}
                      />
                    ) : (
                      <Button
                        label="Revoke verify"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() =>
                          Alert.alert(
                            "Revoke verification?",
                            `Remove verified badge from ${row.organiser_name}?`,
                            [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Revoke",
                                style: "destructive",
                                onPress: () => void toggleVerify(row, "revoked"),
                              },
                            ],
                          )
                        }
                      />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    {isActive ? (
                      <Button
                        label="Block"
                        tone="danger"
                        busy={isBusy}
                        onPress={() => setBlockingOrg(row)}
                      />
                    ) : (
                      <Button
                        label="Unblock"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => promptUnblock(row)}
                      />
                    )}
                  </View>
                </View>

                <Button
                  label="Inspect, edit & view Yatras →"
                  tone="ghost"
                  onPress={() => router.push({ pathname: "/admin/organiser/[id]", params: { id: row.id } })}
                />
              </Card>
            );
          })
        )}
      </ScrollView>

      <ReasonModal
        visible={Boolean(blockingOrg)}
        title={`Block ${blockingOrg?.organiser_name ?? "organiser"}?`}
        subtitle="They will immediately lose account access and cannot create, publish, or manage Yatras. Existing bookings and payments remain preserved."
        label="Blocking reason *"
        placeholder="State the reason for blocking..."
        confirmLabel="Block organiser"
        busy={Boolean(blockingOrg && busyId === blockingOrg.id)}
        onCancel={() => setBlockingOrg(null)}
        onConfirm={(reason) => void confirmBlock(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  chipRow: { gap: 8 },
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
  orgName: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actionRow: { flexDirection: "row", gap: 8 },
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
