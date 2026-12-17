import type { Tabs } from "expo-router";
import { LayoutDashboard, LayoutGrid, Map, Users } from "lucide-react-native";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getTravellerBottomClearance,
  TRAVELLER_TAB_BAR_HEIGHT,
} from "@/src/features/home/TravellerBottomNavigation";
import { homeTheme } from "@/src/theme";

export type AdminTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type TabKey = "home" | "organisers" | "yatras" | "more";

const TAB_CONFIG: Record<TabKey, { label: string }> = {
  home: { label: "Overview" },
  organisers: { label: "Organisers" },
  yatras: { label: "Yatras" },
  more: { label: "More" },
};

function renderTabIcon(name: TabKey, focused: boolean) {
  const color = focused ? homeTheme.colors.PRIMARY_PURPLE : homeTheme.colors.SECONDARY_TEXT;
  const strokeWidth = focused ? 2.2 : 1.85;
  const size = 19;

  switch (name) {
    case "home":
      return <LayoutDashboard size={size} strokeWidth={strokeWidth} color={color} />;
    case "organisers":
      return <Users size={size} strokeWidth={strokeWidth} color={color} />;
    case "yatras":
      return <Map size={size} strokeWidth={strokeWidth} color={color} />;
    case "more":
      return <LayoutGrid size={size} strokeWidth={strokeWidth} color={color} />;
  }
}

export function getAdminBottomClearance(bottomInset: number): number {
  return getTravellerBottomClearance(bottomInset);
}

/**
 * Floating solid capsule bottom navigation bar for Admin tabs matching
 * TravellerBottomNavigation and OrganiserBottomNavigation 1:1.
 */
export function AdminBottomNavigation({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: AdminTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(insets.bottom - 12, 6);

  const visibleRoutes = state.routes.filter(
    (route): route is typeof route & { name: TabKey } =>
      route.name === "home" ||
      route.name === "organisers" ||
      route.name === "yatras" ||
      route.name === "more",
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: bottomOffset }]}>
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
    borderRadius: 28,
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
    lineHeight: 13,
  },
  tabLabelActive: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  tabLabelInactive: {
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
