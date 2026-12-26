import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { ChevronRightIcon, MoreDotsIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminActionMenu,
  AdminConfirmationDialog,
  AdminFilterBar,
  AdminFilterSheet,
  type ActionMenuItem,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminAvatar,
  AdminBanner,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type UserRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  photo_path: string | null;
  is_active: boolean;
  account_status: string;
  blocked_reason: string | null;
  created_at: string;
  home_city: string | null;
  age_years: number | null;
  profile_complete: boolean;
  booking_count: number;
  complaint_count: number;
};

type UserFilter = "all" | "active" | "blocked";
type UserSort = "newest" | "name_asc" | "most_bookings";

export default function AdminTravellersScreen() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [sortBy, setSortBy] = useState<UserSort>("newest");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuUser, setMenuUser] = useState<UserRow | null>(null);
  const [confirmState, setConfirmState] = useState<{
    user: UserRow;
    mode: "block" | "unblock";
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setRows((await rpc<UserRow[]>("admin_list_users")) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load travellers.");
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
    const c = cityFilter.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      const text = `${row.full_name} ${row.phone ?? ""} ${row.home_city ?? ""}`.toLowerCase();
      const qOk = !q || text.includes(q);
      const cOk = !c || (row.home_city ?? "").toLowerCase().includes(c);
      const active = row.is_active && row.account_status === "active";
      const fOk =
        filter === "all" ||
        (filter === "active" && active) ||
        (filter === "blocked" && !active);
      return qOk && cOk && fOk;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "name_asc") return (a.full_name || "").localeCompare(b.full_name || "");
      if (sortBy === "most_bookings") return (b.booking_count ?? 0) - (a.booking_count ?? 0);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [rows, query, cityFilter, filter, sortBy]);

  async function executeBlockAction(reason: string) {
    if (!confirmState) return;
    const { user, mode } = confirmState;
    const blocking = mode === "block";
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_user_block", {
        p_user_id: user.id,
        p_blocked: blocking,
        p_reason: blocking ? reason : null,
      });
      setMessage(
        `${blocking ? "Blocked" : "Unblocked"} ${user.full_name || "traveller"}.`,
      );
      setConfirmState(null);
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

  function menuActionsFor(user: UserRow): ActionMenuItem[] {
    const active = user.is_active && user.account_status === "active";
    return [
      {
        label: "Inspect profile & bookings",
        subtitle: "View full details, bookings, interests & complaints",
        onPress: () =>
          router.push({ pathname: "/admin/traveller/[id]", params: { id: user.id } }),
      },
      active
        ? {
            label: "Block traveller",
            subtitle: "Prevent login and new bookings with an audit reason",
            tone: "destructive",
            onPress: () => setConfirmState({ user, mode: "block" }),
          }
        : {
            label: "Unblock traveller",
            subtitle: "Restore login & booking access",
            tone: "primary",
            onPress: () => setConfirmState({ user, mode: "unblock" }),
          },
    ];
  }

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Travellers", showUtilityActions: true }}
      header={
        <AdminPageHeader
          title="Travellers"
          subtitle={`${visible.length} of ${rows.length} registered traveller accounts`}
        />
      }
    >

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search name, mobile, or city…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "active", label: "Active" },
          { key: "blocked", label: "Blocked" },
        ]}
        onOpenFilters={() => setFilterSheetOpen(true)}
        activeFilterCount={(cityFilter ? 1 : 0) + (sortBy !== "newest" ? 1 : 0)}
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
          title="No matching travellers"
          message="Clear your search or city filter to view all traveller accounts."
          actionLabel="Reset filters"
          onAction={() => {
            setQuery("");
            setCityFilter("");
            setFilter("all");
            setSortBy("newest");
          }}
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((row) => {
            const active = row.is_active && row.account_status === "active";
            return (
              <AdminCard key={row.id}>
                <View style={s.topRow}>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/admin/traveller/[id]", params: { id: row.id } })
                    }
                    style={({ pressed }) => [s.headerPress, pressed && { opacity: 0.78 }]}
                  >
                    <AdminAvatar
                      name={row.full_name || "Traveller"}
                      path={row.photo_path}
                      size={42}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={adminType.cardHeading} numberOfLines={1}>
                        {row.full_name || "Unnamed traveller"}
                      </Text>
                      <Text style={adminType.supporting} numberOfLines={1}>
                        {row.home_city || "No city"} · Age {row.age_years ?? "—"} · Joined{" "}
                        {row.created_at.slice(0, 10)}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => setMenuUser(row)}
                    hitSlop={8}
                    style={s.menuBtn}
                    accessibilityLabel={`Actions for ${row.full_name || "traveller"}`}
                  >
                    <MoreDotsIcon color={adminColors.foreground} size={18} />
                  </Pressable>
                </View>

                <View style={s.badgeRow}>
                  <AdminStatusBadge label={active ? "Active" : row.account_status} />
                  <AdminStatusBadge
                    label={row.profile_complete ? "Profile complete" : "Incomplete"}
                    tone={row.profile_complete ? "neutral" : "warning"}
                  />
                  {(row.complaint_count ?? 0) > 0 ? (
                    <AdminStatusBadge
                      label={`${row.complaint_count} complaints`}
                      tone="warning"
                    />
                  ) : null}
                </View>

                <Text style={adminType.supporting} numberOfLines={1}>
                  {row.booking_count ?? 0} bookings
                </Text>

                {row.blocked_reason ? (
                  <Text style={s.blockNote} numberOfLines={2}>
                    Block reason: {row.blocked_reason}
                  </Text>
                ) : null}

                <View style={s.footer}>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/admin/traveller/[id]", params: { id: row.id } })
                    }
                    style={({ pressed }) => [s.inspectBtn, pressed && { opacity: 0.72 }]}
                  >
                    <Text style={s.inspectText}>Profile & participation history</Text>
                    <ChevronRightIcon color={adminColors.primary} size={14} />
                  </Pressable>
                </View>
              </AdminCard>
            );
          })}
        </View>
      )}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Filter & sort travellers"
        onReset={() => {
          setCityFilter("");
          setSortBy("newest");
        }}
        onClose={() => setFilterSheetOpen(false)}
        groups={[
          {
            title: "Sort order",
            allowClear: false,
            selected: sortBy,
            onSelect: (k) => {
              if (k) setSortBy(k as UserSort);
            },
            options: [
              { key: "newest", label: "Newest joined" },
              { key: "name_asc", label: "Name (A–Z)" },
              { key: "most_bookings", label: "Most bookings" },
            ],
          },
        ]}
        extraContent={
          <AdminInput
            label="Filter by home city"
            value={cityFilter}
            onChangeText={setCityFilter}
            placeholder="e.g. Mumbai, Ahmedabad..."
          />
        }
      />

      <AdminActionMenu
        visible={Boolean(menuUser)}
        title={menuUser?.full_name || "Traveller actions"}
        subtitle={menuUser?.home_city || undefined}
        actions={menuUser ? menuActionsFor(menuUser) : []}
        onClose={() => setMenuUser(null)}
      />

      <AdminConfirmationDialog
        visible={Boolean(confirmState)}
        title={
          confirmState?.mode === "block"
            ? `Block ${confirmState.user.full_name || "traveller"}?`
            : `Unblock ${confirmState?.user.full_name || "traveller"}?`
        }
        subtitle={
          confirmState?.mode === "block"
            ? "Blocking prevents login, new interest requests, and bookings. Existing bookings and payments remain preserved."
            : "Restore login and booking access for this traveller."
        }
        confirmLabel={confirmState?.mode === "block" ? "Block traveller" : "Unblock"}
        tone={confirmState?.mode === "block" ? "destructive" : "primary"}
        withReason={confirmState?.mode === "block"}
        reasonRequired={confirmState?.mode === "block"}
        reasonLabel="Blocking reason *"
        reasonPlaceholder="State the reason for blocking..."
        busy={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={(reason) => void executeBlockAction(reason)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  menuBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  blockNote: {
    fontFamily: adminFonts.medium,
    fontSize: 11.5,
    color: adminColors.destructive,
    fontWeight: "500",
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: adminColors.border,
    paddingTop: 9,
    marginTop: 2,
  },
  inspectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inspectText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: adminColors.primary,
  },
});
