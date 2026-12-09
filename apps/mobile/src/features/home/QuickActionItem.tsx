import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { homeTheme } from "@/src/theme";

type Props = {
  label: string;
  icon: ReactNode;
  onPress: () => void;
};

/** Single quick-access shortcut tile with a soft lavender icon container and label below. */
export function QuickActionItem({ label, icon, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.iconBox}>{icon}</View>
      <Text
        style={styles.label}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: {
    flex: 1,
    alignItems: "center",
    gap: 7,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
  iconBox: {
    width: "100%",
    maxWidth: 74,
    height: 56,
    borderRadius: 15,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
});

