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

type AdminYatraRow = {
  id: string;
  name: string;
  status: string;
  is_hidden: boolean;
  moderation_reason: string | null;
  cancellation_reason: string | null;
  departure_date: string;
  return_date: string;
  total_seats: number;
  confirmed_count: number;
  seats_remaining: number;
  interested_count: number;
  complaint_count: number;
  package_price: number;
  organiser_id: string;
  organiser_name: string;
  starting_city_name: string;
  destination_name: string;
};

type YatraFilter = "all" | "published" | "hidden" | "draft" | "completed" | "cancelled";

const FILTERS: { key: YatraFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "hidden", label: "Hidden" },
  { key: "draft", label: "Draft" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export default function AdminYatras() {
  const [rows, setRows] = useState<AdminYatraRow[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<YatraFilter>("all");
  const [destinationFilter, setDestinationFilter] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [organiserFilter, setOrganiserFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    row: AdminYatraRow;
    action: "hide" | "cancel";
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<AdminYatraRow[]>("admin_list_yatras");
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Yatras.");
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

  const destinations = useMemo(
    () => Array.from(new Set(rows.map((r) => r.destination_name))).sort(),
    [rows],
  );
  const startingCities = useMemo(
    () => Array.from(new Set(rows.map((r) => r.starting_city_name))).sort(),
    [rows],
  );
  const organisers = useMemo(
    () => Array.from(new Set(rows.map((r) => r.organiser_name))).sort(),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const qOk =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.destination_name.toLowerCase().includes(q) ||
        row.starting_city_name.toLowerCase().includes(q) ||
        row.organiser_name.toLowerCase().includes(q);
      const dOk = !destinationFilter || row.destination_name === destinationFilter;
      const cOk = !cityFilter || row.starting_city_name === cityFilter;
      const oOk = !organiserFilter || row.organiser_name === organiserFilter;
      const fOk =
        filter === "all" ||
        (filter === "hidden" && row.is_hidden) ||
        (filter === "draft" && row.status === "draft" && !row.is_hidden) ||
        (filter !== "hidden" && filter !== "draft" && row.status === filter && !row.is_hidden);
      return qOk && dOk && cOk && oOk && fOk;
    });
  }, [rows, query, filter, destinationFilter, cityFilter, organiserFilter]);

  async function moderate(
    row: AdminYatraRow,
    action: "hide" | "unpublish" | "republish" | "cancel",
    reason?: string,
  ) {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_moderate_yatra", {
        p_yatra_id: row.id,
        p_action: action,
        p_reason: reason ?? null,
      });
      setModalState(null);
      setMessage(`Updated "${row.name}" (${action}).`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Yatra.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmSimple(row: AdminYatraRow, action: "unpublish" | "republish") {
    Alert.alert(
      action === "republish" ? "Republish Yatra?" : "Unpublish Yatra?",
      action === "republish"
        ? `Make "${row.name}" visible to travellers again?`
        : `Move "${row.name}" back to draft so it is hidden from search?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: () => void moderate(row, action) },
      ],
    );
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
        <Title>Yatras</Title>
        <Muted>
          Organisers publish directly. Admin can inspect details, hide, unpublish, republish, or cancel listings with a reason.
        </Muted>

        <Field
          label="Search Yatra, destination, starting city, or organiser"
          value={query}
          onChangeText={setQuery}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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

        {destinations.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setDestinationFilter(null)}
              style={[styles.chip, destinationFilter === null && styles.chipActive]}
            >
              <Text style={[styles.chipText, destinationFilter === null && styles.chipTextActive]}>
                All destinations
              </Text>
            </Pressable>
            {destinations.map((dest) => {
              const active = destinationFilter === dest;
              return (
                <Pressable
                  key={dest}
                  onPress={() => setDestinationFilter(active ? null : dest)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{dest}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {startingCities.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setCityFilter(null)}
              style={[styles.chip, cityFilter === null && styles.chipActive]}
            >
              <Text style={[styles.chipText, cityFilter === null && styles.chipTextActive]}>
                All departures
              </Text>
            </Pressable>
            {startingCities.map((city) => {
              const active = cityFilter === city;
              return (
                <Pressable
                  key={city}
                  onPress={() => setCityFilter(active ? null : city)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{city}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {organisers.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setOrganiserFilter(null)}
              style={[styles.chip, organiserFilter === null && styles.chipActive]}
            >
              <Text style={[styles.chipText, organiserFilter === null && styles.chipTextActive]}>
                All organisers
              </Text>
            </Pressable>
            {organisers.map((org) => {
              const active = organiserFilter === org;
              return (
                <Pressable
                  key={org}
                  onPress={() => setOrganiserFilter(active ? null : org)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{org}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading Yatras…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No Yatras match</Text>
            <Muted>Clear filters or search terms.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            return (
              <Card key={row.id}>
                <Pressable
                  onPress={() => router.push({ pathname: "/admin/yatra/[id]", params: { id: row.id } })}
                  style={{ gap: 6 }}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.name}</Text>
                    <Pill label={row.is_hidden ? "hidden" : row.status} />
                  </View>
                  <Muted>
                    {row.organiser_name} · {row.starting_city_name} → {row.destination_name}
                  </Muted>
                  <Muted>
                    {row.departure_date} → {row.return_date} · ₹{Number(row.package_price).toLocaleString("en-IN")}
                  </Muted>
                  <Muted>
                    {row.confirmed_count}/{row.total_seats} confirmed · {row.interested_count} interested ·{" "}
                    {row.complaint_count} complaints
                  </Muted>
                  {row.moderation_reason ? <Muted>Hidden reason: {row.moderation_reason}</Muted> : null}
                  {row.cancellation_reason ? <Muted>Cancel reason: {row.cancellation_reason}</Muted> : null}
                </Pressable>

                <View style={styles.actionRow}>
                  {row.status === "published" && !row.is_hidden ? (
                    <>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Hide"
                          tone="danger"
                          busy={isBusy}
                          onPress={() => setModalState({ row, action: "hide" })}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Unpublish"
                          tone="ghost"
                          busy={isBusy}
                          onPress={() => confirmSimple(row, "unpublish")}
                        />
                      </View>
                    </>
                  ) : null}
                  {(row.is_hidden || row.status === "draft") ? (
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Republish"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => confirmSimple(row, "republish")}
                      />
                    </View>
                  ) : null}
                  {row.status !== "cancelled" && row.status !== "completed" ? (
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Cancel Yatra"
                        tone="danger"
                        busy={isBusy}
                        onPress={() => setModalState({ row, action: "cancel" })}
                      />
                    </View>
                  ) : null}
                </View>

                <Button
                  label="Inspect participants, payments & complaints →"
                  tone="ghost"
                  onPress={() => router.push({ pathname: "/admin/yatra/[id]", params: { id: row.id } })}
                />
              </Card>
            );
          })
        )}
      </ScrollView>

      <ReasonModal
        visible={Boolean(modalState)}
        title={
          modalState?.action === "cancel"
            ? `Cancel "${modalState.row.name}"?`
            : `Hide "${modalState?.row.name}"?`
        }
        subtitle={
          modalState?.action === "cancel"
            ? "Emergency cancellation notifies all confirmed participants and preserves booking & payment records for refund handling."
            : "Hiding moves the Yatra out of public listings and blocks the organiser from republishing it until Admin restores it."
        }
        label={modalState?.action === "cancel" ? "Cancellation reason *" : "Moderation reason *"}
        placeholder="Enter reason..."
        confirmLabel={modalState?.action === "cancel" ? "Cancel Yatra" : "Hide Yatra"}
        busy={Boolean(modalState && busyId === modalState.row.id)}
        onCancel={() => setModalState(null)}
        onConfirm={(reason) => {
          if (modalState) void moderate(modalState.row, modalState.action, reason);
        }}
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
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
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
