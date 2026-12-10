import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminFilterBar,
  AdminFilterSheet,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type AuditLogRow = {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
};

type LogFilter = "all" | "organiser" | "profile" | "yatra" | "moderation" | "payment";
type DateWindow = "all" | "24h" | "7d" | "30d";

export default function AdminAuditLogsScreen() {
  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LogFilter>("all");
  const [actorFilter, setActorFilter] = useState<string | null>(null);
  const [dateWindow, setDateWindow] = useState<DateWindow>("all");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<AuditLogRow[]>("admin_list_audit_logs", { p_limit: 250 });
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load audit logs.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const actors = useMemo(
    () => Array.from(new Set(rows.map((r) => r.actor_name).filter(Boolean))).sort(),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowMs = Date.now();
    const cutoffMs =
      dateWindow === "24h"
        ? nowMs - 86400 * 1000
        : dateWindow === "7d"
          ? nowMs - 7 * 86400 * 1000
          : dateWindow === "30d"
            ? nowMs - 30 * 86400 * 1000
            : 0;

    return rows.filter((row) => {
      const payloadStr = JSON.stringify(row.payload ?? {}).toLowerCase();
      const qOk =
        !q ||
        row.action.toLowerCase().includes(q) ||
        row.entity_type.toLowerCase().includes(q) ||
        (row.entity_id ?? "").toLowerCase().includes(q) ||
        row.actor_name.toLowerCase().includes(q) ||
        payloadStr.includes(q);
      const fOk =
        filter === "all" ||
        (filter === "moderation" &&
          ["gallery", "gallery_photo", "review", "complaint", "traveller_report"].includes(
            row.entity_type,
          )) ||
        row.entity_type === filter;
      const aOk = !actorFilter || row.actor_name === actorFilter;
      const dOk = !cutoffMs || new Date(row.created_at).getTime() >= cutoffMs;
      return qOk && fOk && aOk && dOk;
    });
  }, [rows, query, filter, actorFilter, dateWindow]);

  const activeAdvancedCount = (actorFilter ? 1 : 0) + (dateWindow !== "all" ? 1 : 0);

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Audit logs", showUtilityActions: true }}
      header={
        <AdminPageHeader
          title="Audit logs"
          subtitle={`${visible.length} immutable records · Logs cannot be edited or deleted`}
        />
      }
    >

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search action, actor, entity ID, or reason…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "organiser", label: "Organisers" },
          { key: "profile", label: "Travellers" },
          { key: "yatra", label: "Yatras" },
          { key: "moderation", label: "Moderation" },
          { key: "payment", label: "Payments" },
        ]}
        onOpenFilters={() => setFilterSheetOpen(true)}
        activeFilterCount={activeAdvancedCount}
      />

      {loading && rows.length === 0 ? (
        <AdminSkeleton variant="rows" rows={5} />
      ) : error && rows.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          title="No matching audit entries"
          message="Try clearing your search or date range filter."
          actionLabel="Reset filters"
          onAction={() => {
            setQuery("");
            setFilter("all");
            setActorFilter(null);
            setDateWindow("all");
          }}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((row) => {
            const reason =
              typeof row.payload?.reason === "string" && row.payload.reason.trim()
                ? row.payload.reason.trim()
                : null;
            const payloadEntries = Object.entries(row.payload ?? {}).filter(
              ([k, v]) => k !== "reason" && v !== null && v !== "",
            );

            return (
              <AdminCard key={row.id}>
                <View style={s.rowBetween}>
                  <Text
                    style={[adminType.cardHeading, { flex: 1, textTransform: "capitalize" }]}
                    numberOfLines={1}
                  >
                    {row.action.replace(/_/g, " ")}
                  </Text>
                  <AdminStatusBadge label={row.entity_type} tone="primary" />
                </View>

                <Text style={adminType.supporting}>
                  Actor: {row.actor_name}
                  {row.actor_role ? ` (${row.actor_role})` : ""} ·{" "}
                  {row.created_at.slice(0, 19).replace("T", " ")} UTC
                </Text>

                <Text style={s.monoMeta} numberOfLines={1}>
                  Entity ID: {row.entity_id ?? "—"}
                </Text>

                {reason ? (
                  <Text style={s.reasonText}>Reason: {reason}</Text>
                ) : null}

                {payloadEntries.length > 0 ? (
                  <Text style={s.monoMeta} numberOfLines={2}>
                    {payloadEntries.map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
                  </Text>
                ) : null}
              </AdminCard>
            );
          })}
        </View>
      )}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Filter audit trail"
        onReset={() => {
          setActorFilter(null);
          setDateWindow("all");
        }}
        onClose={() => setFilterSheetOpen(false)}
        groups={[
          {
            title: "Date range",
            allowClear: false,
            selected: dateWindow,
            onSelect: (k) => {
              if (k) setDateWindow(k as DateWindow);
            },
            options: [
              { key: "all", label: "All time" },
              { key: "24h", label: "Last 24 hours" },
              { key: "7d", label: "Last 7 days" },
              { key: "30d", label: "Last 30 days" },
            ],
          },
          ...(actors.length > 0
            ? [
                {
                  title: "Actor",
                  selected: actorFilter,
                  onSelect: setActorFilter,
                  options: actors.map((a) => ({ key: a, label: a })),
                },
              ]
            : []),
        ]}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  monoMeta: {
    fontFamily: adminFonts.mono,
    fontSize: 11,
    color: adminColors.mutedForeground,
  },
  reasonText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: adminColors.deepPurple,
  },
});
