import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { ChevronRightIcon } from "@/src/admin/components/AdminIcons";
import { AdminFilterBar } from "@/src/admin/components/AdminOverlays";
import {
  AdminAvatar,
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type ReportStatusFilter = "all" | "pending" | "reviewed" | "action_taken" | "dismissed";

type TravellerReportRow = {
  id: string;
  traveller_id: string;
  traveller_name: string;
  traveller_phone: string | null;
  traveller_city: string | null;
  traveller_is_active: boolean;
  traveller_account_status: string;
  organiser_id: string;
  organiser_name: string;
  yatra_id: string;
  yatra_name: string;
  reason: string;
  description: string | null;
  status: "pending" | "reviewed" | "action_taken" | "dismissed";
  admin_notes: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
  traveller_report_count: number;
};

export default function AdminTravellerReportsScreen() {
  const [rows, setRows] = useState<TravellerReportRow[]>([]);
  const [filter, setFilter] = useState<ReportStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<TravellerReportRow[]>("admin_list_traveller_reports", {
        p_status: null,
      });
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load traveller reports.");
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
    return rows.filter((r) => {
      const statusOk = filter === "all" || r.status === filter;
      const queryOk =
        !q ||
        [
          r.traveller_name,
          r.traveller_phone ?? "",
          r.traveller_city ?? "",
          r.organiser_name,
          r.yatra_name,
          r.reason,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return statusOk && queryOk;
    });
  }, [rows, filter, query]);

  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Traveller reports", showUtilityActions: true }}
      header={
        <AdminPageHeader
          title="Traveller reports"
          subtitle={`${pendingCount} pending · ${rows.length} total reports submitted by organisers`}
        />
      }
    >

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search traveller, organiser, Yatra, or reason…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All", count: rows.length },
          { key: "pending", label: "Pending", count: pendingCount },
          { key: "reviewed", label: "Reviewed" },
          { key: "action_taken", label: "Action taken" },
          { key: "dismissed", label: "Dismissed" },
        ]}
      />

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={4} />
      ) : error && rows.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          title="No matching traveller reports"
          message="Reports submitted by organisers on Interested Users or Participants appear here."
          actionLabel={query || filter !== "all" ? "Reset filters" : undefined}
          onAction={
            query || filter !== "all"
              ? () => {
                  setQuery("");
                  setFilter("all");
                }
              : undefined
          }
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((row) => {
            const travellerBlocked =
              !row.traveller_is_active || row.traveller_account_status !== "active";
            return (
              <Pressable
                key={row.id}
                onPress={() =>
                  router.push({ pathname: "/admin/report/[id]", params: { id: row.id } })
                }
                style={({ pressed }) => [pressed && { opacity: 0.78 }]}
              >
                <AdminCard>
                  <View style={s.topRow}>
                    <AdminAvatar name={row.traveller_name} size={40} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={adminType.cardHeading} numberOfLines={1}>
                        {row.traveller_name}
                      </Text>
                      <Text style={adminType.supporting} numberOfLines={1}>
                        Reported by {row.organiser_name} · {row.yatra_name}
                      </Text>
                    </View>
                  </View>

                  <View style={s.badgeRow}>
                    <AdminStatusBadge label={row.status} />
                    <AdminStatusBadge
                      label={travellerBlocked ? "Blocked" : "Active"}
                      tone={travellerBlocked ? "destructive" : "success"}
                    />
                    <AdminStatusBadge
                      label={`${row.traveller_report_count} ${row.traveller_report_count === 1 ? "report" : "reports"}`}
                      tone="neutral"
                    />
                  </View>

                  <Text style={s.reasonText}>{row.reason}</Text>
                  {row.description ? (
                    <Text style={adminType.supporting} numberOfLines={2}>
                      {row.description}
                    </Text>
                  ) : null}

                  <Text style={adminType.supporting} numberOfLines={1}>
                    {row.traveller_city || "No city"} · Submitted {row.created_at.slice(0, 10)}
                    {row.reviewed_at ? ` · Reviewed ${row.reviewed_at.slice(0, 10)}` : ""}
                  </Text>

                  <View style={s.footer}>
                    <Text style={s.inspectText}>Inspect history & resolution</Text>
                    <ChevronRightIcon color={adminColors.primary} size={14} />
                  </View>
                </AdminCard>
              </Pressable>
            );
          })}
        </View>
      )}
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  reasonText: {
    fontFamily: adminFonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: adminColors.destructive,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: adminColors.border,
    paddingTop: 9,
    marginTop: 2,
  },
  inspectText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: adminColors.primary,
  },
});
