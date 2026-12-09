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
        <Search
          size={19}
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
    marginTop: -24,
    paddingHorizontal: 18,
    zIndex: 10,
  },
  pill: {
    height: 50,
    borderRadius: 25,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#25212D",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  placeholder: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});

