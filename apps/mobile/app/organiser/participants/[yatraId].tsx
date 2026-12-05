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

type Person = {
  booking_id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  age_years: number | null;
  home_city: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  internal_note: string | null;
  receipt_number: string | null;
};

type GroupFilter = "all" | "in_group" | "not_in_group";

export default function ParticipantsScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Person[]>([]);
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [threadId, setThreadId] = useState<string | null>(null);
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
      const [data, memberIds, threadRes, reportsRes] = await Promise.all([
        rpc<Person[]>("list_participants", { p_yatra_id: yatraId }),
        rpc<string[]>("list_yatra_group_member_ids", { p_yatra_id: yatraId }).catch(() => [] as string[]),
        supabase.from("chat_threads").select("id").eq("yatra_id", yatraId).maybeSingle(),
        supabase
          .from("traveller_reports")
          .select("traveller_id, status")
          .eq("yatra_id", yatraId)
          .neq("status", "dismissed"),
      ]);
      setRows(data ?? []);
      setGroupMemberIds(memberIds ?? []);
      setThreadId((threadRes.data?.id as string | undefined) ?? null);
      const reportMap: Record<string, string> = {};
      for (const r of (reportsRes.data ?? []) as { traveller_id: string; status: string }[]) {
        reportMap[r.traveller_id] = r.status;
      }
      setReportByTraveller(reportMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load participants.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [yatraId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleGroupMember(person: Person, inGroup: boolean) {
    setBusyId(person.user_id);
    setError(null);
    setMessage(null);
    try {
      await rpc("manage_yatra_group_member", {
        p_yatra_id: yatraId,
        p_user_id: person.user_id,
        p_action: inGroup ? "remove" : "add",
      });
      await load(true);
      setMessage(
        inGroup
          ? `Removed ${person.full_name} from the Yatra group.`
          : `Added ${person.full_name} to the Yatra group.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update group membership.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmCancelBooking(person: Person) {
    Alert.alert(
      "Cancel confirmed booking?",
      `Cancel ${person.full_name}'s booking? This frees up the seat and flags any refund handling.`,
      [
        { text: "Keep booking", style: "cancel" },
        {
          text: "Cancel booking",
          style: "destructive",
          onPress: () => void cancelBooking(person.booking_id),
        },
      ],
    );
  }

  async function cancelBooking(bookingId: string) {
    setBusyId(bookingId);
    setError(null);
    setMessage(null);
    try {
      await rpc("cancel_booking", { p_booking_id: bookingId });
      await load(true);
      setMessage("Booking cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveNote() {
    if (!noteFor) return;
    setBusyId(noteFor);
    setError(null);
    try {
      await rpc("set_participant_note", { p_booking_id: noteFor, p_note: note.trim() });
      setNoteFor(null);
      await load(true);
      setMessage("Participant note saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(() => {
    return rows.filter((row) => {
      const cityOk = !city || (row.home_city ?? "").toLowerCase().includes(city.toLowerCase());
      const nameOk = !query || row.full_name.toLowerCase().includes(query.toLowerCase());
      const inGroup = groupMemberIds.includes(row.user_id);
      const groupOk =
        groupFilter === "all" ||
        (groupFilter === "in_group" && inGroup) ||
        (groupFilter === "not_in_group" && !inGroup);
      return cityOk && nameOk && groupOk;
    });
  }, [rows, city, query, groupFilter, groupMemberIds]);

  const inGroupCount = rows.filter((r) => groupMemberIds.includes(r.user_id)).length;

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
            {inGroupCount}/{rows.length} in group
          </Text>
        </View>

        <Title>Confirmed participants</Title>
        <Muted>
          Only confirmed bookings appear here. Travellers join the Yatra group only when you add them.
        </Muted>

        <Card>
          <Field label="Search name" value={query} onChangeText={setQuery} />
          <Field label="City" value={city} onChangeText={setCity} />
          <View style={styles.chipRow}>
            {(
              [
                ["all", "All"],
                ["in_group", "In group"],
                ["not_in_group", "Not in group"],
              ] as [GroupFilter, string][]
            ).map(([key, label]) => {
              const active = groupFilter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setGroupFilter(key)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <View style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Button
              label="Download CSV"
              tone="ghost"
              onPress={() =>
                void Share.share({
                  message: [
                    "name,phone,city,receipt,in_group",
                    ...visible.map(
                      (row) =>
                        `${row.full_name},${row.phone ?? ""},${row.home_city ?? ""},${row.receipt_number ?? ""},${
                          groupMemberIds.includes(row.user_id) ? "yes" : "no"
                        }`,
                    ),
                  ].join("\n"),
                })
              }
            />
          </View>
          {threadId ? (
            <View style={{ flex: 1 }}>
              <Button
                label="Open group chat"
                onPress={() => router.push({ pathname: "/chat/[threadId]", params: { threadId } })}
              />
            </View>
          ) : null}
        </View>
        {!threadId ? (
          <Muted>The Yatra group chat is created automatically when the Yatra is published.</Muted>
        ) : null}

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {noteFor ? (
          <Card>
            <Field label="Internal participant note" value={note} onChangeText={setNote} multiline />
            <View style={styles.actionRow}>
              <View style={{ flex: 1 }}>
                <Button label="Save note" busy={busyId === noteFor} onPress={() => void saveNote()} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Cancel" tone="ghost" onPress={() => setNoteFor(null)} />
              </View>
            </View>
          </Card>
        ) : null}

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading confirmed participants…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No confirmed participants match</Text>
            <Muted>Confirmed bookings appear automatically once payment succeeds.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const inGroup = groupMemberIds.includes(row.user_id);
            return (
              <Card key={row.booking_id}>
                <View style={styles.cardTop}>
                  <Text style={styles.nameText}>{row.full_name}</Text>
                  <Pill label={inGroup ? "in group" : "not in group"} />
                </View>
                <Muted>
                  {row.phone || "No phone"} · {row.email || "No email"} · Age {row.age_years ?? "—"} ·{" "}
                  {row.home_city || "No city"}
                </Muted>
                <Muted>
                  Emergency: {row.emergency_contact_name || "—"} {row.emergency_contact_phone || ""}
                </Muted>
                <Muted>Receipt: {row.receipt_number || "—"}</Muted>
                {row.internal_note ? <Muted>Note: {row.internal_note}</Muted> : null}
                <Button
                  label={inGroup ? "Remove from Yatra group" : "Add to Yatra group"}
                  tone={inGroup ? "ghost" : "primary"}
                  busy={busyId === row.user_id}
                  onPress={() => void toggleGroupMember(row, inGroup)}
                />
                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Add / edit note"
                      tone="ghost"
                      onPress={() => {
                        setNoteFor(row.booking_id);
                        setNote(row.internal_note ?? "");
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Cancel booking"
                      tone="danger"
                      busy={busyId === row.booking_id}
                      onPress={() => confirmCancelBooking(row)}
                    />
                  </View>
                </View>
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
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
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
  actionRow: { flexDirection: "row", gap: 8 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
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
