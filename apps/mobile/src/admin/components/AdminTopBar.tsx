import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, Bell, FileText, LogOut, Settings, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AdminSkeleton } from "@/src/admin/components/AdminLoader";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { StorageImage } from "@/src/components/StorageImage";
import {
  adminColors,
  adminFonts,
  adminRadii,
  adminSpacing,
  adminType,
} from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  NAVBAR_TOP_OFFSET,
} from "@/src/features/home/TravellerHomeNavbar";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

type AdminNotification = {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

type AdminTopBarProps = {
  variant?: "main" | "detail";
  title?: string;
  onBack?: () => void;
  showUtilityActions?: boolean;
  right?: ReactNode;
  backdropOpacity?: Animated.Value;
};

function getInitials(name?: string | null) {
  const clean = (name || "JV").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function TopBarAvatar({
  name,
  path,
  size = 32,
}: {
  name?: string | null;
  path?: string | null;
  size?: number;
}) {
  const fallback = (
    <View
      style={[
        s.avatarFallback,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[s.avatarText, { fontSize: Math.max(11, Math.round(size * 0.36)) }]}>
        {getInitials(name)}
      </Text>
    </View>
  );

  if (!path) return fallback;

  return (
    <StorageImage
      bucket="yatra-media"
      path={path}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: adminColors.secondary,
        borderWidth: 1,
        borderColor: "#D8CCF0",
      }}
      contentFit="cover"
      fallback={fallback}
    />
  );
}

export function AdminTopBar({
  variant = "main",
  onBack,
  showUtilityActions = true,
  right,
  backdropOpacity,
}: AdminTopBarProps) {
  const insets = useSafeAreaInsets();
  const totalHeight = getTravellerNavbarHeight(insets.top);
  const {
    profile,
    signOut,
    unreadNotificationsCount,
    refreshUnreadNotifications,
  } = useSession();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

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

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/home");
    }
  }

  return (
    <>
      <View style={[s.container, { height: totalHeight }]} pointerEvents="box-none">
        <Animated.View
          pointerEvents="none"
          style={[
            s.backdropLayer,
            { height: totalHeight, opacity: backdropOpacity ?? 1 },
          ]}
        >
          <View style={s.whiteFill} />
          <View style={s.bottomHairline} />
          <LinearGradient
            colors={["rgba(56, 36, 95, 0.06)", "rgba(56, 36, 95, 0)"]}
            style={s.bottomShadowGradient}
          />
        </Animated.View>

        <View
          style={[
            s.innerRow,
            { paddingTop: insets.top + NAVBAR_TOP_OFFSET, height: totalHeight },
          ]}
        >
          <View style={s.leftGroup}>
            {variant === "detail" ? (
              <Pressable
                onPress={handleBack}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
              >
                <ArrowLeft size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => router.replace("/admin/home")}
              style={({ pressed }) => [s.brandPress, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel="JainVerse Overview"
            >
              <JainVerseMark size={24} />
            </Pressable>
          </View>

          <View style={s.rightGroup}>
            {right}
            {showUtilityActions ? (
              <>
                <Pressable
                  onPress={() => void openNotifications()}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Notifications${
                    unreadNotificationsCount > 0
                      ? `, ${unreadNotificationsCount} unread`
                      : ""
                  }`}
                  style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
                >
                  <Bell size={19} strokeWidth={1.9} color={homeTheme.colors.DEEP_PURPLE} />
                  {unreadNotificationsCount > 0 ? <View style={s.unreadDot} /> : null}
                </Pressable>

                <Pressable
                  onPress={() => setProfileMenuOpen(true)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Open Admin profile menu"
                  style={({ pressed }) => [s.avatarBtn, pressed && s.pressed]}
                >
                  <TopBarAvatar
                    name={profile?.fullName || "Admin"}
                    path={profile?.photoPath}
                    size={30}
                  />
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </View>

      {/* Admin Notifications Sheet */}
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
              <Text style={adminType.sectionHeading}>Admin Notifications</Text>
              <Pressable
                onPress={() => setNotifOpen(false)}
                hitSlop={8}
                style={s.sheetCloseBtn}
                accessibilityLabel="Close notifications"
              >
                <X color={adminColors.deepPurple} size={16} strokeWidth={2.2} />
              </Pressable>
            </View>
            <ScrollView
              style={{ maxHeight: 380 }}
              contentContainerStyle={{ gap: 9 }}
              showsVerticalScrollIndicator={false}
            >
              {notifLoading ? (
                <AdminSkeleton variant="rows" rows={3} />
              ) : notifications.length === 0 ? (
                <View style={s.sheetState}>
                  <Bell size={20} color={adminColors.primary} strokeWidth={1.9} />
                  <Text style={adminType.cardHeading}>All caught up</Text>
                  <Text style={[adminType.supporting, { textAlign: "center" }]}>
                    No notifications have been delivered to your Admin account yet.
                  </Text>
                </View>
              ) : (
                notifications.map((n) => (
                  <View key={n.id} style={[s.notifCard, !n.read_at && s.notifCardUnread]}>
                    <View style={s.notifTop}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]} numberOfLines={2}>
                        {n.title}
                      </Text>
                      <Text style={s.notifDate}>{n.created_at.slice(0, 10)}</Text>
                    </View>
                    <Text style={adminType.supporting}>{n.body}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Admin Profile / Account Sheet */}
      <Modal
        visible={profileMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileMenuOpen(false)}
      >
        <View style={s.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setProfileMenuOpen(false)}
          />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.profileSheetHead}>
              <TopBarAvatar
                name={profile?.fullName || "Admin"}
                path={profile?.photoPath}
                size={44}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={adminType.cardHeading} numberOfLines={1}>
                  {profile?.fullName || "JainVerse Admin"}
                </Text>
                <Text style={adminType.supporting} numberOfLines={1}>
                  {profile?.email || profile?.phone || "Authorised administrator"}
                </Text>
              </View>
              <View style={s.adminBadge}>
                <Text style={s.adminBadgeText}>Admin</Text>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Pressable
                onPress={() => {
                  setProfileMenuOpen(false);
                  router.push("/admin/settings");
                }}
                style={({ pressed }) => [s.menuBtn, pressed && s.pressed]}
              >
                <Settings size={16} color={adminColors.primary} strokeWidth={2} />
                <Text style={s.menuBtnText}>Platform settings</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setProfileMenuOpen(false);
                  router.push("/admin/audit-logs");
                }}
                style={({ pressed }) => [s.menuBtn, pressed && s.pressed]}
              >
                <FileText size={16} color={adminColors.primary} strokeWidth={2} />
                <Text style={s.menuBtnText}>Audit logs</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setProfileMenuOpen(false);
                  void signOut().then(() => router.replace("/login"));
                }}
                style={({ pressed }) => [s.logoutBtn, pressed && s.pressed]}
              >
                <LogOut size={16} color={adminColors.destructive} strokeWidth={2} />
                <Text style={s.logoutBtnText}>Log out</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 25,
  },
  backdropLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  whiteFill: {
    flex: 1,
    backgroundColor: homeTheme.colors.WHITE,
  },
  bottomHairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#EAE5EF",
  },
  bottomShadowGradient: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -6,
    height: 6,
  },
  innerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: adminSpacing.pageX,
  },
  leftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  brandPress: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  adminBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  adminBadgeText: {
    fontFamily: adminFonts.semibold,
    fontSize: 10.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  rightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: homeTheme.colors.NOTIFICATION_DOT,
    borderWidth: 1.5,
    borderColor: homeTheme.colors.WHITE,
  },
  avatarBtn: {
    marginLeft: 2,
  },
  avatarFallback: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8CCF0",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: adminFonts.heading,
    fontWeight: "700",
    color: adminColors.deepPurple,
  },
  pressed: { opacity: 0.72 },
  backdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: adminColors.surface,
    borderTopLeftRadius: adminRadii.sheet,
    borderTopRightRadius: adminRadii.sheet,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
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
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: adminColors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetState: {
    backgroundColor: adminColors.background,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    gap: 6,
  },
  notifCard: {
    backgroundColor: adminColors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 5,
  },
  notifCardUnread: {
    borderColor: "#CAB7F3",
    backgroundColor: "#F8F5FE",
  },
  notifTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  notifDate: {
    fontFamily: adminFonts.body,
    fontSize: 11,
    color: adminColors.mutedForeground,
  },
  profileSheetHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: adminColors.border,
  },
  menuBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  menuBtnText: {
    fontFamily: adminFonts.semibold,
    fontSize: 13,
    color: adminColors.foreground,
  },
  logoutBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: adminColors.destructiveSoft,
    borderWidth: 1,
    borderColor: adminColors.destructiveBorder,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoutBtnText: {
    fontFamily: adminFonts.semibold,
    fontSize: 13,
    color: adminColors.destructive,
  },
});
