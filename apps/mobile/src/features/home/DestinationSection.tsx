import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DestinationCard } from "@/src/features/home/DestinationCard";
import type { HomeDestinationItem } from "@/src/features/home/homeDataHelpers";
import { homeTheme } from "@/src/theme";

type Props = {
  destinations: HomeDestinationItem[];
  onViewAll: () => void;
  onSelectDestination: (destination: HomeDestinationItem) => void;
};

/**
 * Popular Destinations section rendering Girnar Hills, Palitana, and Shikharji
 * in three horizontally arranged cards.
 */
export function DestinationSection({
  destinations,
  onViewAll,
  onSelectDestination,
}: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Popular Destinations</Text>
        <Pressable
          onPress={onViewAll}
          hitSlop={10}
          style={({ pressed }) => [styles.viewAllBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="View all popular destinations"
        >
          <Text style={styles.viewAllText}>View all</Text>
          <ChevronRight
            size={16}
            strokeWidth={2}
            color={homeTheme.colors.PRIMARY_PURPLE}
          />
        </Pressable>
      </View>

      <View style={styles.gridRow}>
        {destinations.map((dest) => (
          <DestinationCard
            key={dest.key}
            item={dest}
            onPress={() => onSelectDestination(dest)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 22,
  },
  headerRow: {
    paddingHorizontal: 18,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 20.5,
    lineHeight: 26,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  gridRow: {
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
});

