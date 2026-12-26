import type { Tabs } from "expo-router";
import { House, MessagesSquare, Search, UserRound } from "lucide-react-native";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { homeTheme } from "@/src/theme";

type TravellerTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

export const TRAVELLER_TAB_BAR_HEIGHT = 54;
export const TRAVELLER_TAB_BOTTOM_MARGIN = 8;

type TabKey = "home" | "search" | "chats" | "profile";

const TAB_CONFIG: Record<TabKey, { label: string }> = {
  home: { label: "Home" },
  search: { label: "Search" },
  chats: { label: "Chats" },
  profile: { label: "Profile" },
};

function renderTabIcon(name: TabKey, active: boolean) {
  const color = active
    ? homeTheme.colors.PRIMARY_PURPLE
    : homeTheme.colors.SECONDARY_TEXT;
  const strokeWidth = active ? 2.15 : 1.85;
  const size = 19;

  switch (name) {
    case "home":
      return <House size={size} strokeWidth={strokeWidth} color={color} />;
    case "search":
      return <Search size={size} strokeWidth={strokeWidth} color={color} />;
    case "chats":
      return <MessagesSquare size={size} strokeWidth={strokeWidth} color={color} />;
    case "profile":
      return <UserRound size={size} strokeWidth={strokeWidth} color={color} />;
  }
}

export function getTravellerBottomOffset(bottomInset: number): number {
  return bottomInset > 0 ? bottomInset + TRAVELLER_TAB_BOTTOM_MARGIN : 12;
}

export function getTravellerBottomClearance(bottomInset: number): number {
  return TRAVELLER_TAB_BAR_HEIGHT + getTravellerBottomOffset(bottomInset);
}

/**
 * Floating capsule bottom navigation bar with exactly 4 Traveller tabs:
 * Home, Search, Chats, and Profile.
 */
export function TravellerBottomNavigation({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: TravellerTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomOffset = getTravellerBottomOffset(insets.bottom);

  const visibleRoutes = state.routes.filter(
    (route): route is typeof route & { name: TabKey } =>
      route.name === "home" ||
      route.name === "search" ||
      route.name === "chats" ||
      route.name === "profile",
  );

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset }]}
    >
      <View style={styles.capsule}>
        {visibleRoutes.map((route) => {
            const isFocused = state.routes[state.index]?.key === route.key;
            const label = TAB_CONFIG[route.name].label;
            const options = descriptors[route.key]?.options;

            const onPress = () => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            const onLongPress = () => {
              emitter.emit({
                type: "tabLongPress",
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={options?.tabBarAccessibilityLabel ?? label}
                onPress={onPress}
                onLongPress={onLongPress}
                style={({ pressed }) => [
                  styles.tabItem,
                  isFocused && styles.tabItemActive,
                  pressed && styles.tabPressed,
                ]}
              >
                {renderTabIcon(route.name, isFocused)}
                <Text
                  style={[styles.tabLabel, isFocused ? styles.tabLabelActive : styles.tabLabelInactive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 20,
    right: 20,
    zIndex: 30,
  },
  capsule: {
    height: TRAVELLER_TAB_BAR_HEIGHT,
    borderRadius: 27,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#25212D",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  tabItem: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  tabPressed: {
    opacity: 0.8,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 15,
  },
  tabLabelActive: {
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  tabLabelInactive: {
    fontFamily: homeTheme.fonts.medium,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
