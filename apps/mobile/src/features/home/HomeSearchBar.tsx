import { LinearGradient } from "expo-linear-gradient";
import { Search } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { homeTheme } from "@/src/theme";

type Props = {
  onPress: () => void;
};

/**
 * Floating pill search bar overlapping the lower edge of the hero banner,
 * navigating to the existing Search screen.
 */
export function HomeSearchBar({ onPress }: Props) {
  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
        accessibilityRole="search"
        accessibilityLabel="Search Yatra, destination, or organiser"
      >
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.92)", "rgba(246, 242, 252, 0.72)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Search
          size={17}
          strokeWidth={1.9}
          color={homeTheme.colors.SECONDARY_TEXT}
        />
        <Text style={styles.placeholder} numberOfLines={1}>
          Search Yatra, destination, or organiser
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: -20,
    paddingHorizontal: 18,
    zIndex: 10,
  },
  pill: {
    height: 44,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "rgba(255, 255, 255, 0.76)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.9)",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  placeholder: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});

