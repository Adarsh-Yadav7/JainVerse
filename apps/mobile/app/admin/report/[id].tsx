import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { AdminConfirmationDialog } from "@/src/admin/components/AdminOverlays";
import {
  AdminAvatar,
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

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
  const [confirmMode, setConfirmMode] = useState<"block" | "unblock" | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await rpc<ReportDetail>("admin_get_traveller_report_detail", {
          p_report_id: id,
        });
        setDetail(res);
        setAdminNotes(res.report.admin_notes ?? "");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load report details.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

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

  async function executeBlockAction(reason: string) {
    if (!id || !confirmMode) return;
    const blocking = confirmMode === "block";
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_block_traveller_from_report", {
        p_report_id: id,
        p_blocked: blocking,
        p_reason: blocking ? reason : null,
        p_admin_notes: adminNotes.trim() || (blocking ? reason : null),
      });
      setConfirmMode(null);
      setMessage(
        blocking
          ? "Traveller blocked. Login and booking access revoked; audit log recorded."
          : "Traveller account unblocked and audit log recorded.",
      );
      await load(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not ${blocking ? "block" : "unblock"} traveller.`,
      );
    } finally {
      setBusy(false);
    }
  }

  const traveller = detail?.traveller;
  const isTravellerActive = traveller
    ? traveller.is_active && traveller.account_status === "active"
    : true;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Traveller report" }}
      header={
        <AdminPageHeader
          title="Traveller report"
          subtitle={
            detail
              ? `Submitted ${detail.report.created_at.slice(0, 16).replace("T", " ")}${
                  detail.report.reviewed_at
                    ? ` · Reviewed ${detail.report.reviewed_at.slice(0, 10)}${
                        detail.report.reviewed_by_name
                          ? ` by ${detail.report.reviewed_by_name}`
                          : ""
                      }`
                    : ""
                }`
              : "Loading report..."
          }
          right={detail ? <AdminStatusBadge label={detail.report.status} /> : undefined}
        />
      }
    >

      <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
      {error && detail ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      {loading && !detail ? (
        <AdminSkeleton variant="detail" />
      ) : !detail ? (
        <AdminErrorState message={error ?? "Report not found."} onRetry={() => void load()} />
      ) : (
        <>
          <AdminCard>
            <Text style={s.reasonTitle}>{detail.report.reason}</Text>
            <Text style={adminType.body}>
              {detail.report.description || "No additional description or evidence provided."}
            </Text>

            <AdminInput
              label="Admin investigation notes"
              value={adminNotes}
              onChangeText={setAdminNotes}
              placeholder="Internal notes on review or decision..."
              multiline
            />

            <View style={{ gap: 6 }}>
              <Text style={adminType.label}>Update report status</Text>
              <View style={s.chipWrap}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = detail.report.status === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      disabled={busy}
                      onPress={() => void updateStatus(opt.key)}
                      style={[s.chip, active && s.chipActive]}
                    >
                      <Text style={[s.chipText, active && s.chipTextActive]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </AdminCard>

          <AdminSectionHeader title="Reported traveller" />
          <AdminCard>
            <View style={s.profileTop}>
              <AdminAvatar name={detail.traveller.full_name || "Traveller"} size={44} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={adminType.cardHeading} numberOfLines={1}>
                  {detail.traveller.full_name || "Unnamed traveller"}
                </Text>
                <Text style={adminType.supporting}>
                  {detail.traveller.home_city || "—"} · Age {detail.traveller.age_years ?? "—"} ·{" "}
                  {detail.traveller.booking_count} bookings ({detail.traveller.completed_yatra_count}{" "}
                  completed)
                </Text>
              </View>
              <AdminStatusBadge
                label={isTravellerActive ? "active" : detail.traveller.account_status}
              />
            </View>

            <Text style={adminType.supporting}>
              {detail.traveller.phone || "No phone"} · {detail.traveller.email || "No email"}
            </Text>

            {!isTravellerActive && detail.traveller.blocked_reason ? (
              <AdminBanner
                tone="destructive"
                message={`Traveller blocked: ${detail.traveller.blocked_reason}`}
              />
            ) : null}

            <View style={s.actionsRow}>
              <View style={{ flex: 1 }}>
                <AdminButton
                  label="Full profile"
                  variant="outline"
                  size="sm"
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
                  <AdminButton
                    label="Block traveller"
                    variant="destructive"
                    size="sm"
                    busy={busy}
                    onPress={() => setConfirmMode("block")}
                  />
                ) : (
                  <AdminButton
                    label="Unblock traveller"
                    variant="secondary"
                    size="sm"
                    busy={busy}
                    onPress={() => setConfirmMode("unblock")}
                  />
                )}
              </View>
            </View>
          </AdminCard>

          <AdminSectionHeader title="Reporting organiser & Yatra" />
          <AdminCard>
            <Text style={adminType.cardHeading}>{detail.organiser.organiser_name}</Text>
            <Text style={adminType.supporting}>
              {detail.organiser.business_name ? `${detail.organiser.business_name} · ` : ""}
              {detail.organiser.city || "No city"} · Verification:{" "}
              {detail.organiser.verification_status}
            </Text>
            <Text style={adminType.supporting}>
              Yatra: {detail.yatra.name} ({detail.yatra.destination_name || "—"}) ·{" "}
              {detail.yatra.departure_date} → {detail.yatra.return_date}
            </Text>
            <AdminButton
              label="Inspect organiser"
              variant="outline"
              size="sm"
              onPress={() =>
                router.push({
                  pathname: "/admin/organiser/[id]",
                  params: { id: detail.organiser.id },
                })
              }
            />
          </AdminCard>

          <AdminSectionHeader
            title="Report history"
            subtitle={`${detail.report_history.length} total entries`}
          />
          <View style={{ gap: 10 }}>
            {detail.report_history.map((h) => (
              <AdminCard key={h.id}>
                <View style={s.rowBetween}>
                  <Text style={[adminType.cardHeading, { flex: 1 }]}>{h.reason}</Text>
                  <AdminStatusBadge label={h.status} />
                </View>
                <Text style={adminType.supporting}>
                  By {h.organiser_name} · {h.yatra_name} · {h.created_at.slice(0, 10)}
                </Text>
                {h.description ? <Text style={adminType.supporting}>{h.description}</Text> : null}
              </AdminCard>
            ))}
          </View>

          {detail.audit_history.length > 0 ? (
            <>
              <AdminSectionHeader
                title="Audit log trail"
                subtitle={`${detail.audit_history.length} events`}
              />
              <View style={{ gap: 10 }}>
                {detail.audit_history.map((al) => (
                  <AdminCard key={al.id} variant="muted">
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1, textTransform: "capitalize" }]}>
                        {al.action.replace(/_/g, " ")}
                      </Text>
                      <Text style={adminType.supporting}>
                        {al.created_at.slice(0, 16).replace("T", " ")}
                      </Text>
                    </View>
                    <Text style={adminType.supporting}>
                      By {al.actor_name || "System"} · {JSON.stringify(al.payload)}
                    </Text>
                  </AdminCard>
                ))}
              </View>
            </>
          ) : null}
        </>
      )}

      <AdminConfirmationDialog
        visible={Boolean(confirmMode)}
        title={
          confirmMode === "block"
            ? `Block ${detail?.traveller.full_name || "traveller"}?`
            : `Unblock ${detail?.traveller.full_name || "traveller"}?`
        }
        subtitle={
          confirmMode === "block"
            ? "Confirm blocking this reported traveller. Login and new bookings are prevented while existing bookings remain preserved, and this action is audited."
            : `Restore login and booking access for ${detail?.traveller.full_name || "this traveller"}?`
        }
        confirmLabel={confirmMode === "block" ? "Confirm & block" : "Unblock"}
        tone={confirmMode === "block" ? "destructive" : "primary"}
        withReason={confirmMode === "block"}
        reasonRequired={confirmMode === "block"}
        reasonLabel="Blocking reason *"
        reasonPlaceholder="State the Admin reason for blocking this traveller..."
        busy={busy}
        onCancel={() => setConfirmMode(null)}
        onConfirm={(reason) => void executeBlockAction(reason)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  reasonTitle: {
    fontFamily: adminFonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: adminColors.destructive,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  chipActive: {
    backgroundColor: adminColors.primary,
    borderColor: adminColors.primary,
  },
  chipText: {
    fontFamily: adminFonts.medium,
    fontSize: 12,
    fontWeight: "500",
    color: adminColors.foreground,
  },
  chipTextActive: {
    fontFamily: adminFonts.semibold,
    fontWeight: "600",
    color: adminColors.primaryForeground,
  },
  profileTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  actionsRow: { flexDirection: "row", gap: 8 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});
