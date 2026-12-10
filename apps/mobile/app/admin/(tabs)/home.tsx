import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ChevronRightIcon,
  DocumentOutlineIcon,
  FlagOutlineIcon,
  OrganisersIcon,
  PlusIcon,
  ShieldOutlineIcon,
} from "@/src/admin/components/AdminIcons";
import { AdminErrorState } from "@/src/admin/components/AdminFeedback";
import {
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
  AdminStatusBadge,
  type BadgeTone,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminType } from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";
import { rpc } from "@/src/services/api";

type AdminStats = Record<string, number>;

type ComplaintSummary = {
  id: string;
  status: string;
};

type ReportSummary = {
  id: string;
  status: string;
};

function OverviewNavCard({
  icon,
  iconBg = adminColors.secondary,
  title,
  subtitle,
  badgeLabel,
  badgeTone = "neutral",
  onPress,
}: {
  icon: ReactNode;
  iconBg?: string;
  title: string;
  subtitle: string;
  badgeLabel?: string;
  badgeTone?: BadgeTone;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [pressed && s.cardPressed]}
    >
      <AdminCard>
        <View style={s.navCardRow}>
          <View style={[s.iconBox, { backgroundColor: iconBg }]}>{icon}</View>
          <View style={s.navCardBody}>
            <View style={s.navCardTitleRow}>
              <Text style={adminType.cardHeading} numberOfLines={1}>
                {title}
              </Text>
              {badgeLabel ? <AdminStatusBadge label={badgeLabel} tone={badgeTone} /> : null}
            </View>
            <Text style={adminType.supporting} numberOfLines={2}>
              {subtitle}
            </Text>
          </View>
          <ChevronRightIcon color={adminColors.mutedForeground} size={17} />
        </View>
      </AdminCard>
    </Pressable>
  );
}

export default function AdminOverviewScreen() {
  const { refreshUnreadNotifications } = useSession();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [openComplaintsCount, setOpenComplaintsCount] = useState<number | null>(null);
  const [pendingReportsCount, setPendingReportsCount] = useState<number | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);

    try {
      const [dashboardRes, complaintsRes, reportsRes] = await Promise.allSettled([
        rpc<AdminStats>("admin_dashboard"),
        rpc<ComplaintSummary[]>("admin_list_complaints"),
        rpc<ReportSummary[]>("admin_list_traveller_reports", { p_status: "pending" }),
      ]);

      if (
        dashboardRes.status === "rejected" &&
        complaintsRes.status === "rejected" &&
        reportsRes.status === "rejected"
      ) {
        throw dashboardRes.reason;
      }

      if (dashboardRes.status === "fulfilled") {
        setStats(dashboardRes.value);
      }
      if (complaintsRes.status === "fulfilled") {
        setOpenComplaintsCount(
          (complaintsRes.value ?? []).filter((c) => c.status === "open").length,
        );
      }
      if (reportsRes.status === "fulfilled") {
        setPendingReportsCount((reportsRes.value ?? []).length);
      }

      void refreshUnreadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load overview.");
    } finally {
      setRefreshing(false);
    }
  }, [refreshUnreadNotifications]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const totalOrganisers = stats?.organisers;
  const totalTravellers = stats?.travellers ?? stats?.users;

  return (
    <AdminScreen
      inTabs
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      header={
        <AdminPageHeader
          title="Overview"
          subtitle="Manage organisers, travellers, reports, and moderation."
        />
      }
    >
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

      {error ? <AdminErrorState message={error} onRetry={() => void load()} /> : null}

      <AdminSectionHeader
        title="Accounts & directory"
        subtitle="Inspect profiles, verification, and account access"
      />
      <View style={s.cardStack}>
        <OverviewNavCard
          icon={<OrganisersIcon color={adminColors.primary} size={19} />}
          title="Organisers"
          subtitle="Verify, review profiles, view Yatras, and manage organiser access."
          badgeLabel={typeof totalOrganisers === "number" ? `${totalOrganisers} total` : undefined}
          badgeTone="primary"
          onPress={() => router.push("/admin/organisers")}
        />
        <OverviewNavCard
          icon={<OrganisersIcon color={adminColors.deepPurple} size={19} />}
          title="Travellers"
          subtitle="Browse registered travellers, participation history, and account blocks."
          badgeLabel={typeof totalTravellers === "number" ? `${totalTravellers} total` : undefined}
          badgeTone="neutral"
          onPress={() => router.push("/admin/users")}
        />
      </View>

      <AdminSectionHeader
        title="Reports & complaints"
        subtitle="Review safety reports, complaints, and moderation queues"
      />
      <View style={s.cardStack}>
        <OverviewNavCard
          icon={<FlagOutlineIcon color={adminColors.warning} size={19} />}
          iconBg={adminColors.warningSoft}
          title="Traveller reports"
          subtitle="Inspect reports submitted by organisers and record resolutions."
          badgeLabel={
            pendingReportsCount === null
              ? undefined
              : pendingReportsCount > 0
                ? `${pendingReportsCount} pending`
                : "No pending"
          }
          badgeTone={pendingReportsCount && pendingReportsCount > 0 ? "warning" : "success"}
          onPress={() => router.push("/admin/reports")}
        />
        <OverviewNavCard
          icon={<ShieldOutlineIcon color={adminColors.primary} size={19} />}
          title="Complaints & moderation"
          subtitle="Review open complaints, Yatra reviews, and gallery moderation."
          badgeLabel={
            openComplaintsCount === null
              ? undefined
              : openComplaintsCount > 0
                ? `${openComplaintsCount} open`
                : "All clear"
          }
          badgeTone={openComplaintsCount && openComplaintsCount > 0 ? "warning" : "success"}
          onPress={() => router.push("/admin/complaints")}
        />
      </View>
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  quickActions: {
    flexDirection: "row",
    gap: 10,
  },
  cardStack: {
    gap: 10,
  },
  cardPressed: {
    opacity: 0.9,
  },
  navCardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  navCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  navCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});
