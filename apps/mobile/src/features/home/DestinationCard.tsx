import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DESTINATION_IMAGE_ASSETS } from "@/src/features/home/destinationAssets";
import type { HomeDestinationItem } from "@/src/features/home/homeDataHelpers";
import { homeTheme } from "@/src/theme";

type Props = {
  item: HomeDestinationItem;
  onPress: () => void;
};

/** Compact rounded destination card displaying a real Tirth photo and destination title. */
export function DestinationCard({ item, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Explore ${item.displayName}`}
    >
      <View style={styles.imageWrap}>
        <Image
          source={DESTINATION_IMAGE_ASSETS[item.imageKey]}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
        />
      </View>
      <View style={styles.labelWrap}>
        <Text
          style={styles.label}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {item.displayName}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    overflow: "hidden",
    shadowColor: "#25212D",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  imageWrap: {
    width: "100%",
    height: 92,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  labelWrap: {
    paddingHorizontal: 6,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: homeTheme.colors.WHITE,
  },
  label: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
});
