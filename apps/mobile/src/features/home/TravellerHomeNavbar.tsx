import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, Bell } from "lucide-react-native";
import { useCallback, useRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { homeTheme } from "@/src/theme";

export const NAVBAR_INNER_HEIGHT = 48;
export const NAVBAR_TOP_OFFSET = 8;

export function getTravellerNavbarHeight(topInset: number): number {
  return topInset + NAVBAR_TOP_OFFSET + NAVBAR_INNER_HEIGHT;
}
const SCROLL_THRESHOLD_PX = 12;

/**
 * Drives the fixed Traveller Home navbar background opacity on the UI thread
 * with zero React re-renders per scroll frame, compatible with Paper & Fabric.
 */
export function useTravellerHomeNavbarScroll() {
  const scrollY = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const isScrolledRef = useRef(false);

  const handleThreshold = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      const nextScrolled = y > SCROLL_THRESHOLD_PX;
      if (nextScrolled === isScrolledRef.current) return;
      isScrolledRef.current = nextScrolled;

      Animated.timing(backdropOpacity, {
        toValue: nextScrolled ? 1 : 0,
        duration: 220,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start();
    },
    [backdropOpacity],
  );

  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
      useNativeDriver: true,
      listener: handleThreshold,
    }),
  ).current;

  return { backdropOpacity, onScroll };
}

type Props = {
  backdropOpacity: Animated.Value;
  unreadCount: number;
  showBack?: boolean;
  onPressBack?: () => void;
};

/**
 * Fixed top navbar shared across Traveller screens.
 * Blends seamlessly at scroll 0 and animates smoothly to solid white
 * with a subtle bottom border/shadow once vertical scroll exceeds 12px.
 */
export function TravellerHomeNavbar({
  backdropOpacity,
  unreadCount,
  showBack = false,
  onPressBack,
}: Props) {
  const insets = useSafeAreaInsets();
  const totalHeight = insets.top + NAVBAR_TOP_OFFSET + NAVBAR_INNER_HEIGHT;

  function handleBack() {
    if (onPressBack) {
      onPressBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/user/home");
  }

  return (
    <View style={[styles.container, { height: totalHeight }]} pointerEvents="box-none">
      {/* Transparent at scroll 0 so hero background shows through; turns solid white on scroll */}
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

      {/* Fixed foreground content */}
      <View style={[styles.innerRow, { paddingTop: insets.top + NAVBAR_TOP_OFFSET, height: totalHeight }]}>
        <View style={styles.leftGroup}>
          {showBack ? (
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [styles.bellButton, pressed && styles.bellPressed]}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ArrowLeft
                size={18}
                strokeWidth={2}
                color={homeTheme.colors.DEEP_PURPLE}
              />
            </Pressable>
          ) : null}
          <JainVerseMark size={24} />
        </View>

        <Pressable
          onPress={() => router.push("/user/notifications")}
          style={({ pressed }) => [styles.bellButton, pressed && styles.bellPressed]}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Open notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        >
          <Bell
            size={19}
            strokeWidth={1.9}
            color={homeTheme.colors.DEEP_PURPLE}
          />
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
  bellButton: {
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
  bellPressed: {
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

