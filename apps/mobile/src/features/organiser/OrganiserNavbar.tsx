import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, Bell } from "lucide-react-native";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import {
  getTravellerNavbarHeight,
  NAVBAR_TOP_OFFSET,
} from "@/src/features/home/TravellerHomeNavbar";
import { useUnreadNotificationCount } from "@/src/features/notifications/useUnreadNotificationCount";
import { homeTheme } from "@/src/theme";

type Props = {
  backdropOpacity: Animated.Value;
  showBack?: boolean;
  onPressBack?: () => void;
};

/**
 * Shared top navbar for all Organiser screens, matching TravellerHomeNavbar
 * (transparent over top gradient at scroll 0, solid white on scroll).
 */
export function OrganiserNavbar({
  backdropOpacity,
  showBack = false,
  onPressBack,
}: Props) {
  const insets = useSafeAreaInsets();
  const unreadCount = useUnreadNotificationCount();
  const totalHeight = getTravellerNavbarHeight(insets.top);

  function handleBack() {
    if (onPressBack) {
      onPressBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/organiser/home");
  }

  return (
    <View style={[styles.container, { height: totalHeight }]} pointerEvents="box-none">
      <Animated.View
        pointerEvents="none"
        style={[
          styles.backdropLayer,
          { height: totalHeight, opacity: backdropOpacity },
        ]}
      >
        <View style={styles.whiteFill} />
        <View style={styles.bottomHairline} />
        <LinearGradient
          colors={["rgba(56, 36, 95, 0.06)", "rgba(56, 36, 95, 0)"]}
          style={styles.bottomShadowGradient}
        />
      </Animated.View>

      <View
        style={[
          styles.innerRow,
          { paddingTop: insets.top + NAVBAR_TOP_OFFSET, height: totalHeight },
        ]}
      >
        <View style={styles.leftGroup}>
          {showBack ? (
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ArrowLeft size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
            </Pressable>
          ) : null}
          <JainVerseMark size={24} />
        </View>

        <Pressable
          onPress={() => router.push("/organiser/alerts")}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Open alerts${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        >
          <Bell size={19} strokeWidth={1.9} color={homeTheme.colors.DEEP_PURPLE} />
          {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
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
    backgroundColor: homeTheme.colors.BORDER,
  },
  bottomShadowGradient: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -6,
    height: 6,
  },
  innerRow: {
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  leftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255, 255, 255, 0.52)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(104, 69, 184, 0.14)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  iconPressed: {
    opacity: 0.72,
  },
  unreadDot: {
    position: "absolute",
    top: 5,
    right: 6,
    width: 7.5,
    height: 7.5,
    borderRadius: 3.75,
    backgroundColor: homeTheme.colors.NOTIFICATION_DOT,
    borderWidth: 1.5,
    borderColor: homeTheme.colors.WHITE,
  },
});
