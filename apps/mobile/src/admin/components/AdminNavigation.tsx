import type { Tabs } from "expo-router";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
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
    renderIcon: (color) => <OverviewIcon color={color} size={22} />,
  },
  organisers: {
    label: "Organisers",
    renderIcon: (color) => <OrganisersIcon color={color} size={22} />,
  },
  yatras: {
    label: "Yatras",
    renderIcon: (color) => <YatrasIcon color={color} size={22} />,
  },
  more: {
    label: "More",
    renderIcon: (color) => <MoreGridIcon color={color} size={22} />,
  },
};

export type AdminTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

function AdminTabItem({
  label,
  isFocused,
  renderIcon,
  onPress,
  onLongPress,
}: {
  label: string;
  isFocused: boolean;
  renderIcon: (color: string) => ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const pillOpacity = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(pillOpacity, {
      toValue: isFocused ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [isFocused, pillOpacity]);

  const color = isFocused ? adminColors.primary : adminColors.mutedForeground;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={label}
      style={({ pressed }) => [s.tabItem, pressed && { opacity: 0.78 }]}
    >
      <View style={s.iconWrap}>
        <Animated.View
          pointerEvents="none"
          style={[s.activePillBg, { opacity: pillOpacity }]}
        />
        {renderIcon(color)}
      </View>
      <Text style={[s.tabLabel, isFocused && s.tabLabelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function AdminBottomNavigation({
  state,
  descriptors,
  navigation,
}: AdminTabBarProps) {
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
            renderIcon: (c: string) => <OverviewIcon color={c} size={22} />,
          };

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
            <AdminTabItem
              key={route.key}
              label={cfg.label}
              isFocused={isFocused}
              renderIcon={cfg.renderIcon}
              onPress={onPress}
              onLongPress={onLongPress}
            />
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
    ...Platform.select({
      ios: {
        shadowColor: "#25212D",
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: { elevation: 6 },
      default: {},
    }),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 54,
  },
  tabItem: {
    flex: 1,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 2,
  },
  iconWrap: {
    width: 56,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  activePillBg: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: adminColors.secondary,
    borderRadius: 12,
  },
  tabLabel: {
    fontFamily: adminFonts.body,
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: "500",
    color: adminColors.mutedForeground,
  },
  tabLabelActive: {
    fontFamily: adminFonts.heading,
    fontWeight: "700",
    color: adminColors.primary,
  },
});
