import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Flag,
  MessageCircle,
  PhoneCall,
  Search,
  StickyNote,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReportTravellerModal } from "@/src/components/ReportTravellerModal";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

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
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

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
        rpc<string[]>("list_yatra_group_member_ids", { p_yatra_id: yatraId }).catch(
          () => [] as string[],
        ),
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
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
        >
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageTitle}>Confirmed Participants</Text>
              <Text style={styles.pageSubtitle}>
                Only confirmed bookings appear here. Travellers join the Yatra group when added.
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>
                {inGroupCount}/{rows.length} in group
              </Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.filterCard}>
            <View style={styles.searchBar}>
              <Search size={16} color={homeTheme.colors.SECONDARY_TEXT} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search participant name..."
                placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <TextInput
              style={styles.input}
              placeholder="Filter by city..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              value={city}
              onChangeText={setCity}
            />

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
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() =>
                void Share.share({
                  message: [
                    "name,phone,city,receipt,in_group",
                    ...visible.map(
                      (row) =>
                        `${row.full_name},${row.phone ?? ""},${row.home_city ?? ""},${
                          row.receipt_number ?? ""
                        },${groupMemberIds.includes(row.user_id) ? "yes" : "no"}`,
                    ),
                  ].join("\n"),
                })
              }
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
            >
              <Download size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <Text style={styles.secondaryBtnText}>Download CSV</Text>
            </Pressable>

            {threadId ? (
              <Pressable
                onPress={() => router.push({ pathname: "/chat/[threadId]", params: { threadId } })}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
              >
                <MessageCircle size={15} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                <Text style={styles.primaryBtnText}>Open group chat</Text>
              </Pressable>
            ) : null}
          </View>

          {!threadId ? (
            <Text style={styles.infoNote}>
              The Yatra group chat is created automatically when the Yatra is published.
            </Text>
          ) : null}

          {message ? (
            <View style={styles.successBox}>
              <CheckCircle2 size={16} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
              <Text style={styles.successText}>{message}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {noteFor ? (
            <View style={styles.noteEditorCard}>
              <Text style={styles.noteEditorTitle}>Internal participant note</Text>
              <TextInput
                style={[styles.input, styles.noteInput]}
                value={note}
                onChangeText={setNote}
                placeholder="Add rooming preference, health note, or boarding details..."
                placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                multiline
                textAlignVertical="top"
              />
              <View style={styles.actionRow}>
                <Pressable
                  disabled={busyId === noteFor}
                  onPress={() => void saveNote()}
                  style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
                >
                  <Text style={styles.primaryBtnText}>Save note</Text>
                </Pressable>
                <Pressable
                  onPress={() => setNoteFor(null)}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.secondaryBtnText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {loading && rows.length === 0 ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading confirmed participants...</Text>
            </View>
          ) : visible.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <Users size={22} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={1.8} />
              </View>
              <Text style={styles.stateTitle}>No confirmed participants match</Text>
              <Text style={styles.stateSub}>
                Confirmed bookings appear automatically once payment succeeds.
              </Text>
            </View>
          ) : (
            visible.map((row) => {
              const inGroup = groupMemberIds.includes(row.user_id);
              const isBusy = busyId === row.user_id || busyId === row.booking_id;
              return (
                <View key={row.booking_id} style={styles.personCard}>
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.full_name}</Text>
                    <View
                      style={[
                        styles.groupBadge,
                        inGroup ? styles.groupBadgeIn : styles.groupBadgeOut,
                      ]}
                    >
                      <Text
                        style={[
                          styles.groupBadgeText,
                          inGroup ? styles.groupBadgeTextIn : styles.groupBadgeTextOut,
                        ]}
                      >
                        {inGroup ? "In group" : "Not in group"}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.metaText}>
                    {row.phone || "No phone"} · {row.email || "No email"} · Age{" "}
                    {row.age_years ?? "—"} · {row.home_city || "No city"}
                  </Text>

                  <View style={styles.emergencyBox}>
                    <PhoneCall size={13} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                    <Text style={styles.emergencyText}>
                      Emergency: {row.emergency_contact_name || "—"}{" "}
                      {row.emergency_contact_phone || ""}
                    </Text>
                  </View>

                  <Text style={styles.receiptText}>Receipt: {row.receipt_number || "—"}</Text>
                  {row.internal_note ? (
                    <View style={styles.internalNoteBox}>
                      <StickyNote size={13} color="#B45309" strokeWidth={2} />
                      <Text style={styles.internalNoteText}>Note: {row.internal_note}</Text>
                    </View>
                  ) : null}

                  <Pressable
                    disabled={isBusy}
                    onPress={() => void toggleGroupMember(row, inGroup)}
                    style={({ pressed }) => [
                      inGroup ? styles.secondaryBtnFull : styles.primaryBtnFull,
                      pressed && { opacity: 0.88 },
                      isBusy && { opacity: 0.6 },
                    ]}
                  >
                    {inGroup ? (
                      <UserMinus size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                    ) : (
                      <UserPlus size={15} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                    )}
                    <Text style={inGroup ? styles.secondaryBtnText : styles.primaryBtnText}>
                      {inGroup ? "Remove from Yatra group" : "Add to Yatra group"}
                    </Text>
                  </Pressable>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => {
                        setNoteFor(row.booking_id);
                        setNote(row.internal_note ?? "");
                      }}
                      style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
                    >
                      <StickyNote
                        size={14}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                        strokeWidth={2}
                      />
                      <Text style={styles.secondaryBtnText}>Add / edit note</Text>
                    </Pressable>

                    <Pressable
                      disabled={busyId === row.booking_id}
                      onPress={() => confirmCancelBooking(row)}
                      style={({ pressed }) => [
                        styles.dangerBtn,
                        pressed && { opacity: 0.85 },
                        busyId === row.booking_id && { opacity: 0.6 },
                      ]}
                    >
                      <XCircle size={14} color="#B4233C" strokeWidth={2} />
                      <Text style={styles.dangerBtnText}>Cancel booking</Text>
                    </Pressable>
                  </View>

                  {reportByTraveller[row.user_id] ? (
                    <Text style={styles.reportedHint}>
                      Reported to Admin ({reportByTraveller[row.user_id].replace(/_/g, " ")})
                    </Text>
                  ) : (
                    <Pressable
                      onPress={() => setReportingTarget({ id: row.user_id, name: row.full_name })}
                      style={({ pressed }) => [styles.reportBtn, pressed && { opacity: 0.8 }]}
                    >
                      <Flag size={13} color={homeTheme.colors.SECONDARY_TEXT} strokeWidth={2} />
                      <Text style={styles.reportBtnText}>Report traveller</Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/yatras");
        }}
      />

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
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  pageTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
  },
  countPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  countPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  filterCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 9,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 11,
    minHeight: 40,
  },
  searchInput: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  noteInput: {
    minHeight: 76,
    paddingTop: 9,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryBtnFull: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryBtnFull: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: "#FFF1F3",
    borderWidth: 1,
    borderColor: "#F9CCD6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dangerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: "#B4233C",
  },
  infoNote: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#BDECD1",
  },
  successText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SUCCESS,
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B4233C",
  },
  noteEditorCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: "#D8C8F6",
  },
  noteEditorTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  personCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  nameText: {
    flex: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  groupBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  groupBadgeIn: {
    backgroundColor: "#E8F7EF",
  },
  groupBadgeOut: {
    backgroundColor: "#F2EFF6",
  },
  groupBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
  },
  groupBadgeTextIn: {
    color: homeTheme.colors.SUCCESS,
  },
  groupBadgeTextOut: {
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metaText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  emergencyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emergencyText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  receiptText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  internalNoteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "#FEF7E6",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  internalNoteText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: "#92400E",
  },
  reportedHint: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  reportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  reportBtnText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
