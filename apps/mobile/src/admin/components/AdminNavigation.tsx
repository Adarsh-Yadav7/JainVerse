import type { Tabs } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  MoreGridIcon,
  OrganisersIcon,
  OverviewIcon,
  YatrasIcon,
} from "@/src/admin/components/AdminIcons";
import { adminColors, adminFonts } from "@/src/admin/theme";

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    renderIcon: (color: string) => ReactNode;
  }
> = {
  home: {
    label: "Overview",
    renderIcon: (color) => <OverviewIcon color={color} size={19} />,
  },
  organisers: {
    label: "Organisers",
    renderIcon: (color) => <OrganisersIcon color={color} size={19} />,
  },
  yatras: {
    label: "Yatras",
    renderIcon: (color) => <YatrasIcon color={color} size={19} />,
  },
  more: {
    label: "More",
    renderIcon: (color) => <MoreGridIcon color={color} size={18} />,
  },
};

export type AdminTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

export function AdminBottomNavigation({ state, descriptors, navigation }: AdminTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 10 : 8);

  return (
    <View style={[s.container, { paddingBottom: bottomInset }]}>
      <View style={s.row}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const options = descriptors[route.key]?.options;
          const cfg = TAB_CONFIG[route.name] ?? {
            label: options?.title ?? route.name,
            renderIcon: (c: string) => <OverviewIcon color={c} size={19} />,
          };
          const color = isFocused ? adminColors.primary : adminColors.mutedForeground;

          function onPress() {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          }

          function onLongPress() {
            navigation.emit({
              type: "tabLongPress",
              target: route.key,
            });
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={cfg.label}
              style={({ pressed }) => [s.tabItem, pressed && { opacity: 0.8 }]}
            >
              <View style={[s.iconPill, isFocused && s.iconPillActive]}>
                {cfg.renderIcon(color)}
              </View>
              <Text style={[s.tabLabel, isFocused && s.tabLabelActive]} numberOfLines={1}>
                {cfg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    backgroundColor: adminColors.background,
    borderTopWidth: 1,
    borderTopColor: adminColors.border,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 2,
  },
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPillActive: {
    backgroundColor: adminColors.secondary,
  },
  tabLabel: {
    fontFamily: adminFonts.body,
    fontSize: 11.5,
    fontWeight: "500",
    color: adminColors.mutedForeground,
  },
  tabLabelActive: {
    fontFamily: adminFonts.heading,
    fontWeight: "700",
    color: adminColors.primary,
  },
});
