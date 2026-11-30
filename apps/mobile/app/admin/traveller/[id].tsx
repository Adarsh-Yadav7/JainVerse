import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type TravellerDetail = {
  traveller: {
    id: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    is_active: boolean;
    account_status: string;
    blocked_reason: string | null;
    blocked_at: string | null;
    home_city: string | null;
    age_years: number | null;
    occupation_category: string | null;
    occupation_detail: string | null;
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    profile_completed_at: string | null;
    created_at: string;
  };
  bookings: {
    id: string;
    yatra_id: string;
    yatra_name: string;
    departure_date: string;
    status: string;
    amount: number | null;
    payment_status: string | null;
    receipt_number: string | null;
    created_at: string;
  }[];
  interests: {
    id: string;
    yatra_id: string;
    yatra_name: string;
    status: string;
    rejection_reason: string | null;
    created_at: string;
  }[];
  complaints: {
    id: string;
    relation: string;
    target_type: string;
    body: string;
    status: string;
    resolution: string | null;
    created_at: string;
  }[];
};

export default function AdminTravellerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<TravellerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await rpc<TravellerDetail>("admin_get_traveller_detail", { p_user_id: id });
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load traveller.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleBlock(reason: string) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_user_block", { p_user_id: id, p_blocked: true, p_reason: reason });
      setBlockOpen(false);
      setMessage("Traveller blocked. Existing bookings and payment records have been preserved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block traveller.");
    } finally {
      setBusy(false);
    }
  }

  function confirmUnblock() {
    if (!id || !detail) return;
    Alert.alert("Unblock traveller?", `Restore login and booking access for ${detail.traveller.full_name || "this traveller"}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unblock",
        onPress: () =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              await rpc("admin_set_user_block", { p_user_id: id, p_blocked: false, p_reason: null });
              setMessage("Traveller unblocked.");
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unblock traveller.");
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  }

  const user = detail?.traveller;
  const isActive = user ? user.is_active && user.account_status === "active" : true;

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
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>

        {loading && !detail ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading traveller profile…</Muted>
          </Card>
        ) : !user ? (
          <Card>
            <ErrorText>{error ?? "Traveller not found."}</ErrorText>
          </Card>
        ) : (
          <>
            <Title>{user.full_name || "Unnamed traveller"}</Title>
            <View style={styles.badgeRow}>
              <Pill label={isActive ? "Active" : user.account_status} />
              <Pill label={user.profile_completed_at ? "Profile complete" : "Profile incomplete"} />
            </View>

            <Card>
              <Text style={styles.sectionTitle}>Profile details</Text>
              <Muted>Mobile: {user.phone || "—"}</Muted>
              <Muted>Email: {user.email || "—"}</Muted>
              <Muted>City: {user.home_city || "—"} · Age: {user.age_years ?? "—"}</Muted>
              <Muted>
                Occupation: {user.occupation_category || "—"}{" "}
                {user.occupation_detail ? `(${user.occupation_detail})` : ""}
              </Muted>
              <Muted>
                Emergency contact: {user.emergency_contact_name || "—"} {user.emergency_contact_phone || ""}
              </Muted>
              <Muted>Joined: {user.created_at.slice(0, 10)}</Muted>
            </Card>

            {!isActive && user.blocked_reason ? (
              <Card>
                <Text style={styles.warnTitle}>Blocked</Text>
                <Muted>Reason: {user.blocked_reason}</Muted>
                {user.blocked_at ? <Muted>At: {user.blocked_at.slice(0, 16).replace("T", " ")}</Muted> : null}
              </Card>
            ) : null}

            {isActive ? (
              <Button label="Block traveller" tone="danger" busy={busy} onPress={() => setBlockOpen(true)} />
            ) : (
              <Button label="Unblock traveller" tone="ghost" busy={busy} onPress={confirmUnblock} />
            )}

            {message ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{message}</Text>
              </View>
            ) : null}
            <ErrorText>{error}</ErrorText>

            <Text style={styles.sectionTitle}>Bookings ({detail.bookings.length})</Text>
            {detail.bookings.length === 0 ? (
              <Card>
                <Muted>No bookings yet.</Muted>
              </Card>
            ) : (
              detail.bookings.map((b) => (
                <Pressable
                  key={b.id}
                  onPress={() => router.push({ pathname: "/admin/yatra/[id]", params: { id: b.yatra_id } })}
                >
                  <Card>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{b.yatra_name}</Text>
                      <Pill label={b.status} />
                    </View>
                    <Muted>
                      Departure {b.departure_date} · ₹{Number(b.amount ?? 0).toLocaleString("en-IN")} ·{" "}
                      {b.payment_status ?? "—"}
                    </Muted>
                    <Muted>Receipt: {b.receipt_number || "—"}</Muted>
                  </Card>
                </Pressable>
              ))
            )}

            <Text style={styles.sectionTitle}>Interest requests ({detail.interests.length})</Text>
            {detail.interests.length === 0 ? (
              <Card>
                <Muted>No interest requests yet.</Muted>
              </Card>
            ) : (
              detail.interests.map((ir) => (
                <Card key={ir.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>{ir.yatra_name}</Text>
                    <Pill label={ir.status} />
                  </View>
                  <Muted>Requested {ir.created_at.slice(0, 10)}</Muted>
                  {ir.rejection_reason ? <Muted>Rejection note: {ir.rejection_reason}</Muted> : null}
                </Card>
              ))
            )}

            <Text style={styles.sectionTitle}>Complaints ({detail.complaints.length})</Text>
            {detail.complaints.length === 0 ? (
              <Card>
                <Muted>No complaints submitted by or against this traveller.</Muted>
              </Card>
            ) : (
              detail.complaints.map((c) => (
                <Card key={c.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>
                      {c.relation === "against" ? "Against traveller" : "Submitted by traveller"} ({c.target_type})
                    </Text>
                    <Pill label={c.status} />
                  </View>
                  <Muted>{c.body}</Muted>
                  {c.resolution ? <Muted>Resolution: {c.resolution}</Muted> : null}
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      <ReasonModal
        visible={blockOpen}
        title="Block traveller?"
        subtitle="Blocking prevents login, new interest requests, and bookings. Existing bookings and payments remain preserved."
        label="Blocking reason *"
        placeholder="State the reason for blocking this traveller..."
        confirmLabel="Block traveller"
        busy={busy}
        onCancel={() => setBlockOpen(false)}
        onConfirm={(reason) => void handleBlock(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 44 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, marginTop: 4 },
  warnTitle: { fontSize: 15, fontWeight: "700", color: colors.danger },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, flex: 1 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

