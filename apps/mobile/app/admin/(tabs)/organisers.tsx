import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { AdminOrganiserCard } from "@/src/admin/components/AdminDomainCards";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { PlusIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminActionMenu,
  AdminConfirmationDialog,
  AdminFilterBar,
  AdminFilterSheet,
  type ActionMenuItem,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminButton,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type Organiser = {
  id: string;
  organiser_name: string;
  logo_path?: string | null;
  email: string | null;
  mobile: string | null;
  city_name: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  verification_status: string;
  account_status: string;
  blocked_reason: string | null;
  is_featured: boolean;
  admin_notes: string | null;
  yatra_count: number;
  average_rating: number;
  review_count: number;
  open_complaints_count: number;
  created_at?: string;
};

type OrgFilter = "all" | "verified" | "unverified" | "blocked";
type OrgSort = "newest" | "name_asc" | "most_yatras" | "highest_rated" | "complaints";

const SORT_LABELS: Record<OrgSort, string> = {
  newest: "Newest",
  name_asc: "Name A–Z",
  most_yatras: "Most Yatras",
  highest_rated: "Top rated",
  complaints: "Complaints",
};

export default function AdminOrganisersScreen() {
  const [rows, setRows] = useState<Organiser[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrgFilter>("all");
  const [sortBy, setSortBy] = useState<OrgSort>("newest");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuOrg, setMenuOrg] = useState<Organiser | null>(null);
  const [confirmState, setConfirmState] = useState<{
    org: Organiser;
    kind: "block" | "unblock" | "verify" | "revoke";
  } | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<Organiser[]>("admin_list_organisers");
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organisers.");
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

  const counts = useMemo(() => {
    let verified = 0;
    let unverified = 0;
    let blocked = 0;
    for (const r of rows) {
      if (r.verification_status === "verified") verified += 1;
      else unverified += 1;
      if (r.account_status !== "active") blocked += 1;
    }
    return { all: rows.length, verified, unverified, blocked };
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      const qOk =
        !q ||
        row.organiser_name.toLowerCase().includes(q) ||
        (row.email ?? "").toLowerCase().includes(q) ||
        (row.mobile ?? "").toLowerCase().includes(q) ||
        (row.city_name ?? "").toLowerCase().includes(q);
      const fOk =
        filter === "all" ||
        (filter === "verified" && row.verification_status === "verified") ||
        (filter === "unverified" && row.verification_status !== "verified") ||
        (filter === "blocked" && row.account_status !== "active");
      return qOk && fOk;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "name_asc") return a.organiser_name.localeCompare(b.organiser_name);
      if (sortBy === "most_yatras") return (b.yatra_count ?? 0) - (a.yatra_count ?? 0);
      if (sortBy === "highest_rated") return (b.average_rating ?? 0) - (a.average_rating ?? 0);
      if (sortBy === "complaints") {
        return (b.open_complaints_count ?? 0) - (a.open_complaints_count ?? 0);
      }
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    });
  }, [rows, query, filter, sortBy]);

  async function executeConfirmation(reason: string) {
    if (!confirmState) return;
    const { org, kind } = confirmState;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (kind === "verify" || kind === "revoke") {
        const next = kind === "verify" ? "verified" : "revoked";
        await rpc("admin_update_organiser", {
          p_id: org.id,
          p_verification: next,
          p_account_status: org.account_status,
          p_featured: org.is_featured,
          p_notes: org.admin_notes,
          p_reason:
            kind === "verify"
              ? "Verified by admin"
              : reason || "Verification revoked by admin",
        });
        setMessage(
          `${org.organiser_name} ${kind === "verify" ? "verified" : "verification revoked"}.`,
        );
      } else if (kind === "block") {
        await rpc("admin_set_organiser_block", {
          p_id: org.id,
          p_blocked: true,
          p_reason: reason,
        });
        setMessage(
          `Blocked ${org.organiser_name}. Existing bookings and Yatras preserved.`,
        );
      } else {
        await rpc("admin_set_organiser_block", {
          p_id: org.id,
          p_blocked: false,
          p_reason: null,
        });
        setMessage(`Unblocked ${org.organiser_name}.`);
      }
      setConfirmState(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update organiser.");
    } finally {
      setBusy(false);
    }
  }

  function menuActionsFor(org: Organiser): ActionMenuItem[] {
    const isActive = org.account_status === "active";
    const isVerified = org.verification_status === "verified";
    return [
      {
        label: "Inspect & edit organiser",
        subtitle: "View Yatras, reviews, UPI QR & contact details",
        onPress: () =>
          router.push({ pathname: "/admin/organiser/[id]", params: { id: org.id } }),
      },
      isVerified
        ? {
            label: "Revoke verification",
            subtitle: "Remove verified status from public profiles",
            onPress: () => setConfirmState({ org, kind: "revoke" }),
          }
        : {
            label: "Verify organiser",
            subtitle: "Mark organiser as verified across JainVerse",
            tone: "primary",
            onPress: () => setConfirmState({ org, kind: "verify" }),
          },
      isActive
        ? {
            label: "Block organiser",
            subtitle: "Revoke login & publishing access with an audit reason",
            tone: "destructive",
            onPress: () => setConfirmState({ org, kind: "block" }),
          }
        : {
            label: "Unblock organiser",
            subtitle: "Restore organiser login & Yatra management",
            tone: "primary",
            onPress: () => setConfirmState({ org, kind: "unblock" }),
          },
    ];
  }

  return (
    <AdminScreen
      inTabs
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      header={
        <AdminPageHeader
          title="Organisers"
          subtitle={`${rows.length} provisioned organiser ${rows.length === 1 ? "account" : "accounts"}`}
          right={
            <AdminButton
              label="Create"
              size="sm"
              icon={<PlusIcon color={adminColors.primaryForeground} size={14} />}
              onPress={() => router.push("/admin/organiser-form")}
            />
          }
        />
      }
    >

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search name, email, mobile, or city…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All", count: counts.all },
          { key: "verified", label: "Verified", count: counts.verified },
          { key: "unverified", label: "Unverified", count: counts.unverified },
          { key: "blocked", label: "Blocked", count: counts.blocked },
        ]}
        onOpenFilters={() => setFilterSheetOpen(true)}
        activeFilterCount={sortBy === "newest" ? 0 : 1}
        sortLabel={SORT_LABELS[sortBy]}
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
          title="No matching organisers"
          message="Try clearing your search or status filter, or create a new organiser."
          actionLabel={query || filter !== "all" ? "Reset filters" : "Create organiser"}
          onAction={() => {
            if (query || filter !== "all") {
              setQuery("");
              setFilter("all");
            } else {
              router.push("/admin/organiser-form");
            }
          }}
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((row) => (
            <AdminOrganiserCard
              key={row.id}
              organiserName={row.organiser_name}
              logoPath={row.logo_path}
              cityName={row.city_name}
              verificationStatus={row.verification_status}
              accountStatus={row.account_status}
              isFeatured={row.is_featured}
              yatraCount={row.yatra_count ?? 0}
              averageRating={row.average_rating ?? 0}
              reviewCount={row.review_count ?? 0}
              email={row.email}
              mobile={row.mobile}
              upiId={row.upi_id}
              hasQr={Boolean(row.upi_qr_path)}
              openComplaintsCount={row.open_complaints_count ?? 0}
              blockedReason={row.blocked_reason}
              onInspect={() =>
                router.push({ pathname: "/admin/organiser/[id]", params: { id: row.id } })
              }
              onOpenMenu={() => setMenuOrg(row)}
            />
          ))}
        </View>
      )}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Sort & filter organisers"
        groups={[
          {
            title: "Sort order",
            allowClear: false,
            selected: sortBy,
            onSelect: (k) => {
              if (k) setSortBy(k as OrgSort);
            },
            options: [
              { key: "newest", label: "Newest first" },
              { key: "name_asc", label: "Name (A–Z)" },
              { key: "most_yatras", label: "Most Yatras" },
              { key: "highest_rated", label: "Highest rated" },
              { key: "complaints", label: "Most open complaints" },
            ],
          },
        ]}
        onReset={() => {
          setSortBy("newest");
          setFilter("all");
          setQuery("");
        }}
        onClose={() => setFilterSheetOpen(false)}
      />

      <AdminActionMenu
        visible={Boolean(menuOrg)}
        title={menuOrg?.organiser_name ?? "Organiser actions"}
        subtitle={menuOrg?.city_name || "Organiser controls"}
        actions={menuOrg ? menuActionsFor(menuOrg) : []}
        onClose={() => setMenuOrg(null)}
      />

      <AdminConfirmationDialog
        visible={Boolean(confirmState)}
        title={
          confirmState?.kind === "block"
            ? `Block ${confirmState.org.organiser_name}?`
            : confirmState?.kind === "unblock"
              ? `Unblock ${confirmState.org.organiser_name}?`
              : confirmState?.kind === "verify"
                ? `Verify ${confirmState.org.organiser_name}?`
                : `Revoke verification for ${confirmState?.org.organiser_name ?? "organiser"}?`
        }
        subtitle={
          confirmState?.kind === "block"
            ? "They will immediately lose account access and cannot create or manage Yatras. Existing bookings and payments remain preserved."
            : confirmState?.kind === "unblock"
              ? "Restore login and Yatra management access for this organiser."
              : confirmState?.kind === "verify"
                ? "Grant verified organiser badge across listings."
                : "Remove verified badge from public profiles."
        }
        confirmLabel={
          confirmState?.kind === "block"
            ? "Block organiser"
            : confirmState?.kind === "unblock"
              ? "Unblock"
              : confirmState?.kind === "verify"
                ? "Verify"
                : "Revoke"
        }
        tone={
          confirmState?.kind === "block" || confirmState?.kind === "revoke"
            ? "destructive"
            : "primary"
        }
        withReason={confirmState?.kind === "block" || confirmState?.kind === "revoke"}
        reasonRequired={confirmState?.kind === "block"}
        reasonLabel={
          confirmState?.kind === "block" ? "Blocking reason *" : "Reason (optional)"
        }
        reasonPlaceholder="Enter policy or verification reason..."
        busy={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={(reason) => void executeConfirmation(reason)}
      />
    </AdminScreen>
  );
}
