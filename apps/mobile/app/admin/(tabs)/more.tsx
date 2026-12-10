import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import {
  DocumentOutlineIcon,
  FlagOutlineIcon,
  ImagesOutlineIcon,
  OrganisersIcon,
  SettingsOutlineIcon,
  ShieldOutlineIcon,
  WalletOutlineIcon,
} from "@/src/admin/components/AdminIcons";
import { AdminListRow } from "@/src/admin/components/AdminFeedback";
import {
  AdminAvatar,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminType } from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";

function IconBox({ children }: { children: React.ReactNode }) {
  return <View style={s.iconBox}>{children}</View>;
}

export default function AdminMoreScreen() {
  const { profile, signOut } = useSession();

  return (
    <AdminScreen
      inTabs
      header={
        <AdminPageHeader
          title="More"
          subtitle="Directory, moderation, finance, and platform configuration."
        />
      }
    >
      <AdminCard variant="tinted">
        <View style={s.accountRow}>
          <AdminAvatar name={profile?.fullName || "Admin"} path={profile?.photoPath} size={44} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text style={adminType.cardHeading} numberOfLines={1}>
              {profile?.fullName || "JainVerse Admin"}
            </Text>
            <Text style={adminType.supporting} numberOfLines={1}>
              {profile?.email || profile?.phone || "Authorised administrator"}
            </Text>
          </View>
          <AdminStatusBadge label="Admin" tone="primary" />
        </View>
      </AdminCard>

      <AdminSectionHeader title="Directory & safety" />
      <AdminCard style={{ paddingVertical: 4 }}>
        <AdminListRow
          leading={
            <IconBox>
              <OrganisersIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Travellers"
          subtitle="Profiles, participation history & account blocks"
          onPress={() => router.push("/admin/users")}
          showDivider
        />
        <AdminListRow
          leading={
            <IconBox>
              <FlagOutlineIcon color={adminColors.warning} size={17} />
            </IconBox>
          }
          title="Traveller reports"
          subtitle="Organiser reports against travellers & resolution"
          onPress={() => router.push("/admin/reports")}
          showDivider
        />
        <AdminListRow
          leading={
            <IconBox>
              <ShieldOutlineIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Complaints & moderation"
          subtitle="Complaints queue, review moderation & gallery links"
          onPress={() => router.push("/admin/complaints")}
          showDivider
        />
        <AdminListRow
          leading={
            <IconBox>
              <ImagesOutlineIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Photo galleries moderation"
          subtitle="Inspect post-Yatra albums and hide/restore photos"
          onPress={() => router.push("/admin/galleries")}
        />
      </AdminCard>

      <AdminSectionHeader title="Finance & compliance" />
      <AdminCard style={{ paddingVertical: 4 }}>
        <AdminListRow
          leading={
            <IconBox>
              <WalletOutlineIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Payments & refunds"
          subtitle="Collections, organiser totals, refunds & CSV export"
          onPress={() => router.push("/admin/payments")}
          showDivider
        />
        <AdminListRow
          leading={
            <IconBox>
              <DocumentOutlineIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Audit logs"
          subtitle="Immutable chronological record of platform actions"
          onPress={() => router.push("/admin/audit-logs")}
        />
      </AdminCard>

      <AdminSectionHeader title="Configuration" />
      <AdminCard style={{ paddingVertical: 4 }}>
        <AdminListRow
          leading={
            <IconBox>
              <SettingsOutlineIcon color={adminColors.primary} size={17} />
            </IconBox>
          }
          title="Platform settings"
          subtitle="Support details, fees, policies, master lists & dev OTP"
          onPress={() => router.push("/admin/settings")}
        />
      </AdminCard>

      <View style={s.logoutWrap}>
        <AdminButton
          label="Log out"
          variant="destructive"
          onPress={() => void signOut().then(() => router.replace("/login"))}
        />
      </View>
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: adminColors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutWrap: {
    marginTop: 4,
  },
});
