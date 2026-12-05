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
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type ReportStatus = "pending" | "reviewed" | "action_taken" | "dismissed";

type ReportDetail = {
  report: {
    id: string;
    reason: string;
    description: string | null;
    status: ReportStatus;
    admin_notes: string | null;
    reviewed_by_name: string | null;
    reviewed_at: string | null;
    created_at: string;
    updated_at: string;
  };
  traveller: {
    id: string;
    full_name: string | null;
    phone: string | null;
    email: string | null;
    home_city: string | null;
    date_of_birth: string | null;
    age_years: number | null;
    occupation_category: string | null;
    occupation_detail: string | null;
    is_active: boolean;
    account_status: string;
    blocked_reason: string | null;
    blocked_at: string | null;
    booking_count: number;
    completed_yatra_count: number;
  };
  organiser: {
    id: string;
    organiser_name: string;
    business_name: string | null;
    mobile: string | null;
    email: string | null;
    city: string | null;
    verification_status: string;
    account_status: string;
  };
  yatra: {
    id: string;
    name: string;
    status: string;
    departure_date: string;
    return_date: string;
    destination_name: string | null;
  };
  report_history: {
    id: string;
    organiser_id: string;
    organiser_name: string;
    yatra_id: string;
    yatra_name: string;
    reason: string;
    description: string | null;
    status: string;
    created_at: string;
  }[];
  audit_history: {
    id: string;
    action: string;
    entity_type: string;
    actor_name: string | null;
    payload: Record<string, unknown>;
    created_at: string;
  }[];
};

const STATUS_OPTIONS: { key: ReportStatus; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "reviewed", label: "Reviewed" },
  { key: "action_taken", label: "Action Taken" },
  { key: "dismissed", label: "Dismissed" },
];

export default function AdminTravellerReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await rpc<ReportDetail>("admin_get_traveller_report_detail", { p_report_id: id });
      setDetail(res);
      setAdminNotes(res.report.admin_notes ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load report details.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateStatus(nextStatus: ReportStatus) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_update_traveller_report_status", {
        p_report_id: id,
        p_status: nextStatus,
        p_admin_notes: adminNotes.trim() || null,
      });
      setMessage(`Report status updated to ${nextStatus.replace(/_/g, " ")}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update report status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBlockTraveller(reason: string) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_block_traveller_from_report", {
        p_report_id: id,
        p_blocked: true,
        p_reason: reason,
        p_admin_notes: adminNotes.trim() || reason,
      });
      setBlockModalOpen(false);
      setMessage("Traveller blocked. Login and booking access revoked; audit log recorded.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block traveller.");
    } finally {
      setBusy(false);
    }
  }

  function confirmUnblockTraveller() {
    if (!id || !detail) return;
    Alert.alert(
      "Unblock traveller?",
      `Restore login and booking access for ${detail.traveller.full_name || "this traveller"}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unblock",
          onPress: () =>
            void (async () => {
              setBusy(true);
              setError(null);
              setMessage(null);
              try {
                await rpc("admin_block_traveller_from_report", {
                  p_report_id: id,
                  p_blocked: false,
                  p_reason: null,
                  p_admin_notes: adminNotes.trim() || null,
                });
                setMessage("Traveller account unblocked and audit log recorded.");
                await load(true);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not unblock traveller.");
              } finally {
                setBusy(false);
              }
            })(),
        },
      ],
    );
  }

  const traveller = detail?.traveller;
  const isTravellerActive = traveller
    ? traveller.is_active && traveller.account_status === "active"
    : true;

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

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && !detail ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading report details…</Muted>
          </Card>
        ) : !detail ? (
          <Card>
            <Muted>Report not found.</Muted>
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.cardTop}>
                <Title>Traveller Report</Title>
                <Pill label={detail.report.status} />
              </View>
              <Text style={styles.reasonTitle}>{detail.report.reason}</Text>
              <Muted>
                {detail.report.description || "No additional description or evidence provided."}
              </Muted>
              <Muted>
                Submitted {detail.report.created_at.slice(0, 16).replace("T", " ")}
                {detail.report.reviewed_at
                  ? ` · Reviewed ${detail.report.reviewed_at.slice(0, 16).replace("T", " ")}${
                      detail.report.reviewed_by_name ? ` by ${detail.report.reviewed_by_name}` : ""
                    }`
                  : ""}
              </Muted>

              <Field
                label="Admin investigation notes"
                value={adminNotes}
                onChangeText={setAdminNotes}
                placeholder="Internal notes on review or decision..."
                multiline
              />

              <Text style={styles.subLabel}>Update report status</Text>
              <View style={styles.chipWrap}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = detail.report.status === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      disabled={busy}
                      onPress={() => void updateStatus(opt.key)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <Card>
              <View style={styles.cardTop}>
                <Text style={styles.sectionTitle}>Reported Traveller Profile</Text>
                <Pill label={isTravellerActive ? "active" : detail.traveller.account_status} />
              </View>
              <Text style={styles.strongText}>
                {detail.traveller.full_name || "Unnamed traveller"}
              </Text>
              <Muted>
                {detail.traveller.phone || "No phone"} · {detail.traveller.email || "No email"}
              </Muted>
              <Muted>
                City: {detail.traveller.home_city || "—"} · Age: {detail.traveller.age_years ?? "—"} ·
                Bookings: {detail.traveller.booking_count} ({detail.traveller.completed_yatra_count}{" "}
                completed)
              </Muted>
              {!isTravellerActive && detail.traveller.blocked_reason ? (
                <View style={styles.blockBanner}>
                  <Text style={styles.blockBannerTitle}>Traveller Account Blocked</Text>
                  <Muted>Reason: {detail.traveller.blocked_reason}</Muted>
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Full profile"
                    tone="ghost"
                    onPress={() =>
                      router.push({
                        pathname: "/admin/traveller/[id]",
                        params: { id: detail.traveller.id },
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  {isTravellerActive ? (
                    <Button
                      label="Block traveller"
                      tone="danger"
                      busy={busy}
                      onPress={() => setBlockModalOpen(true)}
                    />
                  ) : (
                    <Button
                      label="Unblock traveller"
                      tone="ghost"
                      busy={busy}
                      onPress={confirmUnblockTraveller}
                    />
                  )}
                </View>
              </View>
            </Card>

            <Card>
              <Text style={styles.sectionTitle}>Reporting Organiser & Yatra</Text>
              <Text style={styles.strongText}>{detail.organiser.organiser_name}</Text>
              <Muted>
                {detail.organiser.business_name ? `${detail.organiser.business_name} · ` : ""}
                {detail.organiser.city || "No city"} · Verification:{" "}
                {detail.organiser.verification_status}
              </Muted>
              <Muted>
                Yatra: {detail.yatra.name} ({detail.yatra.destination_name || "—"}) ·{" "}
                {detail.yatra.departure_date} → {detail.yatra.return_date}
              </Muted>
              <Button
                label="View organiser profile →"
                tone="ghost"
                onPress={() =>
                  router.push({
                    pathname: "/admin/organiser/[id]",
                    params: { id: detail.organiser.id },
                  })
                }
              />
            </Card>

            <Text style={styles.sectionHeading}>
              Relevant Report History ({detail.report_history.length})
            </Text>
            {detail.report_history.map((h) => (
              <Card key={h.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.itemTitle}>{h.reason}</Text>
                  <Pill label={h.status} />
                </View>
                <Muted>
                  By {h.organiser_name} · Yatra: {h.yatra_name} · {h.created_at.slice(0, 10)}
                </Muted>
                {h.description ? <Muted>{h.description}</Muted> : null}
              </Card>
            ))}

            {detail.audit_history.length > 0 ? (
              <>
                <Text style={styles.sectionHeading}>
                  Audit Log Trail ({detail.audit_history.length})
                </Text>
                {detail.audit_history.map((al) => (
                  <Card key={al.id}>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{al.action.replace(/_/g, " ")}</Text>
                      <Text style={styles.dateMeta}>{al.created_at.slice(0, 16).replace("T", " ")}</Text>
                    </View>
                    <Muted>
                      By {al.actor_name || "System"} · {JSON.stringify(al.payload)}
                    </Muted>
                  </Card>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <ReasonModal
        visible={blockModalOpen}
        title={`Block ${detail?.traveller.full_name || "traveller"}?`}
        subtitle="Confirm blocking this reported traveller. They will be prevented from logging in or submitting new Yatra requests/bookings. Existing bookings remain preserved, and this action is permanently audited."
        confirmLabel="Confirm & block"
        placeholder="State the Admin reason for blocking this traveller..."
        busy={busy}
        onCancel={() => setBlockModalOpen(false)}
        onConfirm={(reason) => void handleBlockTraveller(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  reasonTitle: { fontSize: 16, fontWeight: "700", color: colors.danger },
  subLabel: { fontSize: 13, fontWeight: "600", color: colors.ink, marginTop: 4 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  sectionHeading: { fontSize: 16, fontWeight: "700", color: colors.ink, marginTop: 4 },
  strongText: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  itemTitle: { fontSize: 14, fontWeight: "700", color: colors.ink, flex: 1 },
  dateMeta: { fontSize: 11.5, color: colors.muted },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  blockBanner: {
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    gap: 4,
  },
  blockBannerTitle: { fontSize: 13, fontWeight: "700", color: colors.danger },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

