import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { AdminYatraCard } from "@/src/admin/components/AdminDomainCards";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminActionMenu,
  AdminConfirmationDialog,
  AdminFilterBar,
  AdminFilterSheet,
  type ActionMenuItem,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
} from "@/src/admin/components/AdminPrimitives";
import { rpc } from "@/src/services/api";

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

type YatraFilter = "all" | "published" | "ongoing" | "hidden" | "draft" | "completed" | "cancelled";
type DateScope = "all" | "upcoming" | "past";
type SortOrder = "departure_asc" | "departure_desc" | "confirmed_desc" | "complaints_desc" | "price_desc";

export default function AdminYatrasScreen() {
  const [rows, setRows] = useState<AdminYatraRow[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<YatraFilter>("all");
  const [destinationFilter, setDestinationFilter] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [organiserFilter, setOrganiserFilter] = useState<string | null>(null);
  const [dateScope, setDateScope] = useState<DateScope>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("departure_asc");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuRow, setMenuRow] = useState<AdminYatraRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    row: AdminYatraRow;
    action: "hide" | "unpublish" | "republish" | "cancel";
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

  const todayIso = new Date().toISOString().slice(0, 10);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      const qOk =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.destination_name.toLowerCase().includes(q) ||
        row.starting_city_name.toLowerCase().includes(q) ||
        row.organiser_name.toLowerCase().includes(q);
      const dOk = !destinationFilter || row.destination_name === destinationFilter;
      const cOk = !cityFilter || row.starting_city_name === cityFilter;
      const oOk = !organiserFilter || row.organiser_name === organiserFilter;
      const dateOk =
        dateScope === "all" ||
        (dateScope === "upcoming" && row.departure_date >= todayIso) ||
        (dateScope === "past" && row.departure_date < todayIso);
      const fOk =
        filter === "all" ||
        (filter === "hidden" && row.is_hidden) ||
        (filter === "draft" && row.status === "draft" && !row.is_hidden) ||
        (filter !== "hidden" && filter !== "draft" && row.status === filter && !row.is_hidden);
      return qOk && dOk && cOk && oOk && dateOk && fOk;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "departure_desc") return b.departure_date.localeCompare(a.departure_date);
      if (sortOrder === "confirmed_desc") return (b.confirmed_count ?? 0) - (a.confirmed_count ?? 0);
      if (sortOrder === "complaints_desc") return (b.complaint_count ?? 0) - (a.complaint_count ?? 0);
      if (sortOrder === "price_desc") return Number(b.package_price) - Number(a.package_price);
      return a.departure_date.localeCompare(b.departure_date);
    });
  }, [
    rows,
    query,
    filter,
    destinationFilter,
    cityFilter,
    organiserFilter,
    dateScope,
    sortOrder,
    todayIso,
  ]);

  const activeAdvancedCount =
    (destinationFilter ? 1 : 0) +
    (cityFilter ? 1 : 0) +
    (organiserFilter ? 1 : 0) +
    (dateScope !== "all" ? 1 : 0) +
    (sortOrder !== "departure_asc" ? 1 : 0);

  async function moderate(
    row: AdminYatraRow,
    action: "hide" | "unpublish" | "republish" | "cancel",
    reason?: string,
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_moderate_yatra", {
        p_yatra_id: row.id,
        p_action: action,
        p_reason: reason ?? null,
      });
      setConfirmAction(null);
      setMessage(`Updated "${row.name}" (${action}).`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Yatra.");
    } finally {
      setBusy(false);
    }
  }

  function menuActionsFor(row: AdminYatraRow): ActionMenuItem[] {
    const actions: ActionMenuItem[] = [
      {
        label: "Inspect Yatra",
        subtitle: "View participants, interests, payments & complaints",
        onPress: () =>
          router.push({ pathname: "/admin/yatra/[id]", params: { id: row.id } }),
      },
    ];

    if (row.status === "published" && !row.is_hidden) {
      actions.push(
        {
          label: "Hide from search",
          subtitle: "Remove from traveller search until restored by Admin",
          tone: "destructive",
          onPress: () => setConfirmAction({ row, action: "hide" }),
        },
        {
          label: "Unpublish to draft",
          subtitle: "Move back to draft status",
          onPress: () => setConfirmAction({ row, action: "unpublish" }),
        },
      );
    }

    if (row.is_hidden || row.status === "draft") {
      actions.push({
        label: "Republish Yatra",
        subtitle: "Make visible to travellers again",
        tone: "primary",
        onPress: () => setConfirmAction({ row, action: "republish" }),
      });
    }

    if (row.status !== "cancelled" && row.status !== "completed") {
      actions.push({
        label: "Cancel Yatra",
        subtitle: "Emergency cancel with reason; preserves refund records",
        tone: "destructive",
        onPress: () => setConfirmAction({ row, action: "cancel" }),
      });
    }

    return actions;
  }

  function resetAllFilters() {
    setQuery("");
    setFilter("all");
    setDestinationFilter(null);
    setCityFilter(null);
    setOrganiserFilter(null);
    setDateScope("all");
    setSortOrder("departure_asc");
  }

  return (
    <AdminScreen
      inTabs
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      header={
        <AdminPageHeader
          title="Yatras"
          subtitle="Inspect listings, monitor bookings & complaints, and moderate visibility."
        />
      }
    >

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search destination, city, or organiser…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "published", label: "Published" },
          { key: "ongoing", label: "Ongoing" },
          { key: "hidden", label: "Hidden" },
          { key: "draft", label: "Draft" },
          { key: "completed", label: "Completed" },
          { key: "cancelled", label: "Cancelled" },
        ]}
        onOpenFilters={() => setFilterSheetOpen(true)}
        activeFilterCount={activeAdvancedCount}
      />

      <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
      {error && rows.length > 0 ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={4} />
      ) : error && rows.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          title="No matching Yatras"
          message="Clear active search terms or advanced filters to see all Yatras."
          actionLabel="Reset filters"
          onAction={resetAllFilters}
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((row) => (
            <AdminYatraCard
              key={row.id}
              name={row.name}
              organiserName={row.organiser_name}
              startingCity={row.starting_city_name}
              destination={row.destination_name}
              departureDate={row.departure_date}
              returnDate={row.return_date}
              price={row.package_price}
              confirmedCount={row.confirmed_count}
              totalSeats={row.total_seats}
              interestedCount={row.interested_count}
              complaintCount={row.complaint_count}
              statusLabel={row.is_hidden ? "hidden" : row.status}
              moderationReason={row.moderation_reason}
              cancellationReason={row.cancellation_reason}
              onInspect={() =>
                router.push({ pathname: "/admin/yatra/[id]", params: { id: row.id } })
              }
              onOpenMenu={() => setMenuRow(row)}
            />
          ))}
        </View>
      )}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Filter & sort Yatras"
        onReset={resetAllFilters}
        onClose={() => setFilterSheetOpen(false)}
        groups={[
          {
            title: "Date range",
            allowClear: false,
            selected: dateScope,
            onSelect: (k) => {
              if (k) setDateScope(k as DateScope);
            },
            options: [
              { key: "all", label: "All dates" },
              { key: "upcoming", label: "Upcoming" },
              { key: "past", label: "Past" },
            ],
          },
          {
            title: "Sort order",
            allowClear: false,
            selected: sortOrder,
            onSelect: (k) => {
              if (k) setSortOrder(k as SortOrder);
            },
            options: [
              { key: "departure_asc", label: "Departure (soonest)" },
              { key: "departure_desc", label: "Departure (latest)" },
              { key: "confirmed_desc", label: "Most confirmed" },
              { key: "complaints_desc", label: "Most complaints" },
              { key: "price_desc", label: "Highest price" },
            ],
          },
          ...(destinations.length > 0
            ? [
              {
                title: "Destination",
                selected: destinationFilter,
                onSelect: setDestinationFilter,
                options: destinations.map((d) => ({ key: d, label: d })),
              },
            ]
            : []),
          ...(startingCities.length > 0
            ? [
              {
                title: "Departure city",
                selected: cityFilter,
                onSelect: setCityFilter,
                options: startingCities.map((c) => ({ key: c, label: c })),
              },
            ]
            : []),
          ...(organisers.length > 0
            ? [
              {
                title: "Organiser",
                selected: organiserFilter,
                onSelect: setOrganiserFilter,
                options: organisers.map((o) => ({ key: o, label: o })),
              },
            ]
            : []),
        ]}
      />

      <AdminActionMenu
        visible={Boolean(menuRow)}
        title={menuRow?.name ?? "Yatra actions"}
        subtitle={
          menuRow
            ? `${menuRow.starting_city_name} → ${menuRow.destination_name}`
            : undefined
        }
        actions={menuRow ? menuActionsFor(menuRow) : []}
        onClose={() => setMenuRow(null)}
      />

      <AdminConfirmationDialog
        visible={Boolean(confirmAction)}
        title={
          confirmAction?.action === "cancel"
            ? `Cancel "${confirmAction.row.name}"?`
            : confirmAction?.action === "hide"
              ? `Hide "${confirmAction.row.name}"?`
              : confirmAction?.action === "republish"
                ? `Republish "${confirmAction.row.name}"?`
                : `Unpublish "${confirmAction?.row.name ?? "Yatra"}"?`
        }
        subtitle={
          confirmAction?.action === "cancel"
            ? "Emergency cancellation notifies all confirmed participants and preserves booking & payment records for refund handling."
            : confirmAction?.action === "hide"
              ? "Hiding removes the Yatra from public listings and blocks the organiser from republishing it until Admin restores it."
              : confirmAction?.action === "republish"
                ? "Restore this Yatra to published listings?"
                : "Move this Yatra back to draft so it is hidden from search?"
        }
        confirmLabel={
          confirmAction?.action === "cancel"
            ? "Cancel Yatra"
            : confirmAction?.action === "hide"
              ? "Hide Yatra"
              : confirmAction?.action === "republish"
                ? "Republish"
                : "Unpublish"
        }
        tone={
          confirmAction?.action === "cancel" || confirmAction?.action === "hide"
            ? "destructive"
            : "primary"
        }
        withReason={confirmAction?.action === "cancel" || confirmAction?.action === "hide"}
        reasonRequired
        reasonLabel={
          confirmAction?.action === "cancel" ? "Cancellation reason *" : "Moderation reason *"
        }
        reasonPlaceholder="Enter reason..."
        busy={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={(reason) => {
          if (confirmAction) {
            void moderate(confirmAction.row, confirmAction.action, reason || undefined);
          }
        }}
      />
    </AdminScreen>
  );
}
