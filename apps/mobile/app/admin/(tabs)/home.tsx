import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BellOutlineIcon,
  CloseIcon,
  DocumentOutlineIcon,
  FlagOutlineIcon,
  PlusIcon,
  ShieldOutlineIcon,
  WalletOutlineIcon,
} from "@/src/admin/components/AdminIcons";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminListRow,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminAvatar,
  AdminButton,
  AdminCard,
  AdminMetricCard,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

type AdminStats = Record<string, number>;

type RecentOrganiser = {
  id: string;
  organiser_name: string;
  logo_path: string | null;
  city_name: string | null;
  verification_status: string;
  account_status: string;
  yatra_count: number;
  created_at?: string;
};

type RecentYatra = {
  id: string;
  name: string;
  status: string;
  is_hidden: boolean;
  organiser_name: string;
  destination_name: string;
  departure_date: string;
  confirmed_count: number;
  total_seats: number;
};

type RecentPayment = {
  id: string;
  traveller_name: string;
  yatra_name: string;
  amount: number;
  status: string;
  refund_status: string;
  created_at: string;
};

type RecentComplaint = {
  id: string;
  target_type: string;
  target_label: string | null;
  body: string;
  status: string;
  created_by_name: string;
  created_at: string;
};

type RecentAudit = {
  id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  created_at: string;
};

type RecentReport = {
  id: string;
  status: string;
};

type AdminNotification = {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

export default function AdminOverviewScreen() {
  const {
    profile,
    signOut,
    unreadNotificationsCount,
    refreshUnreadNotifications,
  } = useSession();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentOrgs, setRecentOrgs] = useState<RecentOrganiser[]>([]);
  const [recentYatras, setRecentYatras] = useState<RecentYatra[]>([]);
  const [recentPayments, setRecentPayments] = useState<RecentPayment[]>([]);
  const [openComplaints, setOpenComplaints] = useState<RecentComplaint[]>([]);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [recentAudit, setRecentAudit] = useState<RecentAudit[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const dashboard = await rpc<AdminStats>("admin_dashboard");
      setStats(dashboard);

      const [orgsRes, yatrasRes, payRes, cmpRes, repRes, auditRes] =
        await Promise.allSettled([
          rpc<RecentOrganiser[]>("admin_list_organisers"),
          rpc<RecentYatra[]>("admin_list_yatras"),
          rpc<RecentPayment[]>("admin_list_payments"),
          rpc<RecentComplaint[]>("admin_list_complaints"),
          rpc<RecentReport[]>("admin_list_traveller_reports", { p_status: "pending" }),
          rpc<RecentAudit[]>("admin_list_audit_logs", { p_limit: 5 }),
        ]);

      if (orgsRes.status === "fulfilled") {
        setRecentOrgs((orgsRes.value ?? []).slice(0, 3));
      }
      if (yatrasRes.status === "fulfilled") {
        const published = (yatrasRes.value ?? []).filter(
          (y) => y.status === "published" && !y.is_hidden,
        );
        setRecentYatras(published.slice(0, 3));
      }
      if (payRes.status === "fulfilled") {
        setRecentPayments((payRes.value ?? []).slice(0, 3));
      }
      if (cmpRes.status === "fulfilled") {
        setOpenComplaints(
          (cmpRes.value ?? []).filter((c) => c.status === "open").slice(0, 3),
        );
      }
      if (repRes.status === "fulfilled") {
        setPendingReportsCount((repRes.value ?? []).length);
      }
      if (auditRes.status === "fulfilled") {
        setRecentAudit((auditRes.value ?? []).slice(0, 4));
      }
      void refreshUnreadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load platform overview.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUnreadNotifications]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function openNotifications() {
    setNotifOpen(true);
    if (!profile?.userId) return;
    setNotifLoading(true);
    try {
      const { data } = await supabase
        .from("notifications")
        .select("id, title, body, read_at, created_at")
        .eq("user_id", profile.userId)
        .order("created_at", { ascending: false })
        .limit(20);
      setNotifications((data ?? []) as AdminNotification[]);
      const unreadIds = (data ?? [])
        .filter((n) => !n.read_at)
        .map((n) => n.id as string);
      if (unreadIds.length > 0) {
        await supabase
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .in("id", unreadIds);
        void refreshUnreadNotifications();
      }
    } finally {
      setNotifLoading(false);
    }
  }

  const metrics: {
    label: string;
    value: string;
    accent?: boolean;
    onPress?: () => void;
  }[] = stats
    ? [
        {
          label: "Registered travellers",
          value: String(stats.travellers ?? stats.users ?? 0),
          onPress: () => router.push("/admin/users"),
        },
        {
          label: "Active travellers",
          value: String(stats.active_travellers ?? stats.active_users ?? 0),
          onPress: () => router.push("/admin/users"),
        },
        {
          label: "Total organisers",
          value: String(stats.organisers ?? 0),
          onPress: () => router.push("/admin/organisers"),
        },
        {
          label: "Published Yatras",
          value: String(stats.published ?? 0),
          onPress: () => router.push("/admin/yatras"),
        },
        {
          label: "Upcoming Yatras",
          value: String(stats.upcoming ?? 0),
          onPress: () => router.push("/admin/yatras"),
        },
        {
          label: "Completed Yatras",
          value: String(stats.completed ?? 0),
          onPress: () => router.push("/admin/yatras"),
        },
        {
          label: "Confirmed bookings",
          value: String(stats.bookings ?? 0),
          accent: true,
        },
        {
          label: "Successful payments",
          value: String(stats.payments ?? 0),
          onPress: () => router.push("/admin/payments"),
        },
        {
          label: "Gross collected",
          value: `₹${Number(stats.collected ?? 0).toLocaleString("en-IN")}`,
          accent: true,
          onPress: () => router.push("/admin/payments"),
        },
        {
          label: "Platform revenue",
          value: `₹${Number(stats.platform_revenue ?? 0).toLocaleString("en-IN")}`,
          onPress: () => router.push("/admin/payments"),
        },
        {
          label: "Cancellations",
          value: String(stats.cancellations ?? 0),
        },
        {
          label: "Refunds",
          value: String(stats.refunds ?? 0),
          onPress: () => router.push("/admin/payments"),
        },
      ]
    : [];

  const attentionItems = [
    openComplaints.length > 0
      ? {
          title: `${openComplaints.length}+ open moderation complaints`,
          subtitle: "Review complaints and record resolutions",
          badge: "Open",
          tone: "warning" as const,
          onPress: () => router.push("/admin/complaints"),
        }
      : null,
    pendingReportsCount > 0
      ? {
          title: `${pendingReportsCount} pending traveller ${pendingReportsCount === 1 ? "report" : "reports"}`,
          subtitle: "Submitted by organisers for Admin review",
          badge: "Pending",
          tone: "warning" as const,
          onPress: () => router.push("/admin/reports"),
        }
      : null,
    (stats?.refunds ?? 0) > 0
      ? {
          title: `${stats?.refunds ?? 0} refund records on file`,
          subtitle: "Verify provider references before completion",
          badge: "Finance",
          tone: "info" as const,
          onPress: () => router.push("/admin/payments"),
        }
      : null,
  ].filter(Boolean) as {
    title: string;
    subtitle: string;
    badge: string;
    tone: "warning" | "info";
    onPress: () => void;
  }[];

  return (
    <AdminScreen inTabs refreshing={refreshing} onRefresh={() => void load(true)}>
      <AdminPageHeader
        kicker="JainVerse Admin"
        title="Overview"
        subtitle="Platform health, live activity, and governance controls."
        right={
          <View style={s.headerActions}>
            <Pressable
              onPress={() => void openNotifications()}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Notifications${unreadNotificationsCount > 0 ? `, ${unreadNotificationsCount} unread` : ""}`}
              style={({ pressed }) => [s.iconCircle, pressed && { opacity: 0.78 }]}
            >
              <BellOutlineIcon color={adminColors.foreground} size={18} />
              {unreadNotificationsCount > 0 ? <View style={s.unreadDot} /> : null}
            </Pressable>

            <Pressable
              onPress={() => setProfileMenuOpen(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Open admin account menu"
              style={({ pressed }) => [pressed && { opacity: 0.78 }]}
            >
              <AdminAvatar name={profile?.fullName || "Admin"} path={profile?.photoPath} size={38} />
            </Pressable>
          </View>
        }
      />

      <View style={s.quickActions}>
        <View style={{ flex: 1 }}>
          <AdminButton
            label="Create organiser"
            icon={<PlusIcon color={adminColors.primaryForeground} size={15} />}
            onPress={() => router.push("/admin/organiser-form")}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AdminButton
            label="Audit logs"
            variant="outline"
            icon={<DocumentOutlineIcon color={adminColors.foreground} size={15} />}
            onPress={() => router.push("/admin/audit-logs")}
          />
        </View>
      </View>

      {loading && !stats ? (
        <AdminSkeleton rows={6} grid />
      ) : error && !stats ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <AdminSectionHeader title="Key metrics" subtitle="Live platform totals" />
          <View style={s.kpiGrid}>
            {metrics.map((item) => (
              <AdminMetricCard
                key={item.label}
                label={item.label}
                value={item.value}
                accent={item.accent}
                onPress={item.onPress}
              />
            ))}
          </View>
        </>
      )}

      {attentionItems.length > 0 ? (
        <>
          <AdminSectionHeader
            title="Attention required"
            subtitle="Open moderation and finance items"
          />
          <AdminCard variant="tinted" style={{ paddingVertical: 6 }}>
            {attentionItems.map((item, idx) => (
              <AdminListRow
                key={item.title}
                leading={<FlagOutlineIcon color={adminColors.warning} size={18} />}
                title={item.title}
                subtitle={item.subtitle}
                badgeLabel={item.badge}
                badgeTone={item.tone}
                onPress={item.onPress}
                showDivider={idx < attentionItems.length - 1}
              />
            ))}
          </AdminCard>
        </>
      ) : null}

      <AdminSectionHeader
        title="Recent activity"
        subtitle="Immutable admin & platform trail"
        actionLabel="View all"
        onAction={() => router.push("/admin/audit-logs")}
      />
      {recentAudit.length === 0 ? (
        <AdminEmptyState
          title="No recent audit events"
          message="Administrative and sensitive platform actions appear here chronologically."
        />
      ) : (
        <AdminCard style={{ paddingVertical: 6 }}>
          {recentAudit.map((row, idx) => (
            <AdminListRow
              key={row.id}
              leading={<ShieldOutlineIcon color={adminColors.primary} size={17} />}
              title={row.action.replace(/_/g, " ")}
              subtitle={`${row.actor_name} · ${row.created_at.slice(0, 16).replace("T", " ")} UTC`}
              badgeLabel={row.entity_type}
              onPress={() => router.push("/admin/audit-logs")}
              showDivider={idx < recentAudit.length - 1}
            />
          ))}
        </AdminCard>
      )}

      <AdminSectionHeader
        title="Recent organisers"
        actionLabel="View all"
        onAction={() => router.push("/admin/organisers")}
      />
      {recentOrgs.length === 0 ? (
        <AdminEmptyState
          title="No organisers yet"
          message="Create an organiser account to start provisioning Yatras."
          actionLabel="Create organiser"
          onAction={() => router.push("/admin/organiser-form")}
        />
      ) : (
        <AdminCard style={{ paddingVertical: 6 }}>
          {recentOrgs.map((org, idx) => (
            <AdminListRow
              key={org.id}
              leading={<AdminAvatar name={org.organiser_name} path={org.logo_path} size={36} />}
              title={org.organiser_name}
              subtitle={`${org.city_name || "No city"} · ${org.yatra_count ?? 0} Yatras`}
              badgeLabel={org.account_status === "active" ? org.verification_status : org.account_status}
              onPress={() =>
                router.push({ pathname: "/admin/organiser/[id]", params: { id: org.id } })
              }
              showDivider={idx < recentOrgs.length - 1}
            />
          ))}
        </AdminCard>
      )}

      <AdminSectionHeader
        title="Recently published Yatras"
        actionLabel="View all"
        onAction={() => router.push("/admin/yatras")}
      />
      {recentYatras.length === 0 ? (
        <AdminEmptyState
          title="No published Yatras"
          message="Published Yatras from active organisers will appear here."
        />
      ) : (
        <AdminCard style={{ paddingVertical: 6 }}>
          {recentYatras.map((y, idx) => (
            <AdminListRow
              key={y.id}
              title={y.name}
              subtitle={`${y.organiser_name} · ${y.destination_name}`}
              meta={`${y.departure_date} · ${y.confirmed_count}/${y.total_seats} seats`}
              badgeLabel={y.status}
              onPress={() =>
                router.push({ pathname: "/admin/yatra/[id]", params: { id: y.id } })
              }
              showDivider={idx < recentYatras.length - 1}
            />
          ))}
        </AdminCard>
      )}

      <AdminSectionHeader
        title="Latest payments"
        actionLabel="View all"
        onAction={() => router.push("/admin/payments")}
      />
      {recentPayments.length === 0 ? (
        <AdminEmptyState
          title="No payments recorded"
          message="Traveller transactions and refund statuses appear here."
        />
      ) : (
        <AdminCard style={{ paddingVertical: 6 }}>
          {recentPayments.map((pay, idx) => (
            <AdminListRow
              key={pay.id}
              leading={<WalletOutlineIcon color={adminColors.primary} size={17} />}
              title={`₹${Number(pay.amount).toLocaleString("en-IN")} · ${pay.traveller_name}`}
              subtitle={`${pay.yatra_name} · ${pay.created_at.slice(0, 10)}`}
              badgeLabel={pay.refund_status !== "none" ? `Refund: ${pay.refund_status}` : pay.status}
              onPress={() => router.push("/admin/payments")}
              showDivider={idx < recentPayments.length - 1}
            />
          ))}
        </AdminCard>
      )}

      <AdminSectionHeader
        title="Outstanding complaints"
        actionLabel="View all"
        onAction={() => router.push("/admin/complaints")}
      />
      {openComplaints.length === 0 ? (
        <AdminEmptyState
          title="No open complaints"
          message="All moderation complaints are currently resolved or dismissed."
        />
      ) : (
        <AdminCard style={{ paddingVertical: 6 }}>
          {openComplaints.map((cmp, idx) => (
            <AdminListRow
              key={cmp.id}
              title={`${cmp.target_type}${cmp.target_label ? `: ${cmp.target_label}` : ""}`}
              subtitle={cmp.body}
              meta={`By ${cmp.created_by_name} · ${cmp.created_at.slice(0, 10)}`}
              badgeLabel={cmp.status}
              onPress={() => router.push("/admin/complaints")}
              showDivider={idx < openComplaints.length - 1}
            />
          ))}
        </AdminCard>
      )}

      {/* Notifications Sheet */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setNotifOpen(false)} />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={adminType.sectionHeading}>Admin notifications</Text>
              <Pressable onPress={() => setNotifOpen(false)} hitSlop={8}>
                <CloseIcon color={adminColors.mutedForeground} size={18} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 10 }}>
              {notifLoading ? (
                <AdminSkeleton rows={3} />
              ) : notifications.length === 0 ? (
                <AdminEmptyState
                  title="All caught up"
                  message="No notifications have been delivered to your Admin account yet."
                />
              ) : (
                notifications.map((n) => (
                  <AdminCard key={n.id} variant={n.read_at ? "default" : "tinted"}>
                    <View style={s.notifTop}>
                      <Text style={adminType.cardHeading}>{n.title}</Text>
                      <Text style={adminType.supporting}>{n.created_at.slice(0, 10)}</Text>
                    </View>
                    <Text style={adminType.supporting}>{n.body}</Text>
                  </AdminCard>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Admin Profile / Account Menu */}
      <Modal
        visible={profileMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileMenuOpen(false)}
      >
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setProfileMenuOpen(false)} />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.profileSheetHead}>
              <AdminAvatar name={profile?.fullName || "Admin"} path={profile?.photoPath} size={46} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={adminType.cardHeading} numberOfLines={1}>
                  {profile?.fullName || "JainVerse Admin"}
                </Text>
                <Text style={adminType.supporting} numberOfLines={1}>
                  {profile?.email || profile?.phone || "Authorised administrator"}
                </Text>
              </View>
              <AdminStatusBadge label="Admin" tone="primary" />
            </View>

            <View style={{ gap: 8 }}>
              <AdminButton
                label="Platform settings"
                variant="outline"
                onPress={() => {
                  setProfileMenuOpen(false);
                  router.push("/admin/settings");
                }}
              />
              <AdminButton
                label="Audit logs"
                variant="outline"
                onPress={() => {
                  setProfileMenuOpen(false);
                  router.push("/admin/audit-logs");
                }}
              />
              <AdminButton
                label="Log out"
                variant="destructive"
                onPress={() => {
                  setProfileMenuOpen(false);
                  void signOut().then(() => router.replace("/login"));
                }}
              />
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: adminColors.primary,
    borderWidth: 1.5,
    borderColor: adminColors.background,
  },
  quickActions: {
    flexDirection: "row",
    gap: 10,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: adminColors.background,
    borderTopLeftRadius: adminRadii.sheet,
    borderTopRightRadius: adminRadii.sheet,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 14,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: adminColors.borderStrong,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  notifTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  profileSheetHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: adminColors.border,
  },
});
