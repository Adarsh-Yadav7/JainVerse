import { Image } from "expo-image";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AdminEmptyState, AdminSkeleton } from "@/src/admin/components/AdminFeedback";
import {
  BellOutlineIcon,
  ChevronLeftIcon,
  CloseIcon,
} from "@/src/admin/components/AdminIcons";
import {
  AdminAvatar,
  AdminButton,
  AdminCard,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import {
  adminColors,
  adminFonts,
  adminRadii,
  adminSpacing,
  adminType,
} from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";

const BRAND_MARK = require("@/assets/brand-mark.png");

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
};

export function AdminTopBar({
  variant = "main",
  title,
  onBack,
  showUtilityActions = variant === "main",
  right,
}: AdminTopBarProps) {
  const insets = useSafeAreaInsets();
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

  const badgeLabel =
    unreadNotificationsCount > 9 ? "9+" : String(unreadNotificationsCount);

  return (
    <>
      <View style={[s.wrapper, { paddingTop: insets.top }]}>
        <View style={s.bar}>
          {variant === "detail" ? (
            <View style={s.detailLeft}>
              <Pressable
                onPress={handleBack}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={({ pressed }) => [s.backIconBtn, pressed && s.pressed]}
              >
                <ChevronLeftIcon color={adminColors.foreground} size={19} />
              </Pressable>
              <Text style={s.detailTitle} numberOfLines={1}>
                {title || "Admin"}
              </Text>
            </View>
          ) : (
            <Pressable
              onPress={() => router.replace("/admin/home")}
              style={({ pressed }) => [s.brandRow, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel="JainVerse Admin Overview"
            >
              <View style={s.logoFrame}>
                <Image source={BRAND_MARK} style={s.logoImg} contentFit="contain" />
              </View>
              <View style={s.brandIdentity}>
                <Text style={s.brandTitle} numberOfLines={1}>
                  JainVerse
                </Text>
                <View style={s.adminTag}>
                  <Text style={s.adminTagText}>Admin</Text>
                </View>
              </View>
            </Pressable>
          )}

          <View style={s.rightGroup}>
            {right}
            {showUtilityActions ? (
              <>
                <Pressable
                  onPress={() => void openNotifications()}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Notifications${
                    unreadNotificationsCount > 0
                      ? `, ${unreadNotificationsCount} unread`
                      : ""
                  }`}
                  style={({ pressed }) => [s.bellBtn, pressed && s.pressed]}
                >
                  <BellOutlineIcon color={adminColors.foreground} size={19} />
                  {unreadNotificationsCount > 0 ? (
                    <View style={s.unreadBadge}>
                      <Text style={s.unreadBadgeText}>{badgeLabel}</Text>
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  onPress={() => setProfileMenuOpen(true)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Open Admin profile menu"
                  style={({ pressed }) => [s.avatarBtn, pressed && s.pressed]}
                >
                  <AdminAvatar
                    name={profile?.fullName || "Admin"}
                    path={profile?.photoPath}
                    size={36}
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
              <AdminAvatar
                name={profile?.fullName || "Admin"}
                path={profile?.photoPath}
                size={46}
              />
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
    </>
  );
}

const s = StyleSheet.create({
  wrapper: {
    backgroundColor: adminColors.background,
    borderBottomWidth: 1,
    borderBottomColor: adminColors.border,
    ...Platform.select({
      ios: {
        shadowColor: "#25212D",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 4,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  bar: {
    height: 56,
    paddingHorizontal: adminSpacing.pageX,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },
  logoFrame: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: adminColors.secondary,
    borderWidth: 1,
    borderColor: "#DFD4F3",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoImg: {
    width: 24,
    height: 24,
  },
  brandIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
  },
  brandTitle: {
    fontFamily: adminFonts.heading,
    fontSize: 17,
    fontWeight: "700",
    color: adminColors.foreground,
    letterSpacing: -0.3,
  },
  adminTag: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 7,
    backgroundColor: adminColors.secondary,
    borderWidth: 1,
    borderColor: "#DFD4F3",
  },
  adminTagText: {
    fontFamily: adminFonts.heading,
    fontSize: 10.5,
    fontWeight: "700",
    color: adminColors.primary,
    letterSpacing: 0.3,
  },
  detailLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  detailTitle: {
    flex: 1,
    fontFamily: adminFonts.heading,
    fontSize: 17,
    fontWeight: "700",
    color: adminColors.foreground,
    letterSpacing: -0.2,
  },
  rightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    paddingHorizontal: 4,
    backgroundColor: adminColors.primary,
    borderWidth: 1.5,
    borderColor: adminColors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: {
    fontFamily: adminFonts.heading,
    fontSize: 9.5,
    fontWeight: "700",
    color: adminColors.primaryForeground,
  },
  avatarBtn: {
    borderRadius: 18,
  },
  pressed: { opacity: 0.76 },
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
