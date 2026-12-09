import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NAVBAR_INNER_HEIGHT } from "@/src/features/home/TravellerHomeNavbar";
import { homeTheme } from "@/src/theme";

const HERO_TEMPLE_IMAGE = require("../../../assets/banners/shikharji.jpg");

/**
 * Top sunrise/lavender scenic temple hero sitting behind the transparent navbar,
 * pairing native deep-purple typography on the left with full-bleed temple photography.
 */
export function HomeHeroSection() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const topClearance = insets.top + NAVBAR_INNER_HEIGHT;

  // Occupy ~36% of initial viewport with clean room above the overlapping search pill.
  const heroHeight = Math.round(
    Math.min(Math.max(height * 0.365, topClearance + 196), 338),
  );
  const compactWidth = width < 375;

  return (
    <View style={[styles.root, { height: heroHeight }]}>
      <Image
        source={HERO_TEMPLE_IMAGE}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="right center"
        transition={180}
      />

      {/* Top atmospheric lavender mist behind the transparent navbar */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          "rgba(235, 226, 250, 0.90)",
          "rgba(243, 236, 252, 0.48)",
          "rgba(250, 247, 255, 0.08)",
        ]}
        locations={[0, 0.38, 0.72]}
        style={StyleSheet.absoluteFill}
      />

      {/* Left sunrise/lavender wash so headline & subtitle stay crystal clear */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          "rgba(245, 238, 252, 0.90)",
          "rgba(245, 238, 252, 0.68)",
          "rgba(245, 238, 252, 0.14)",
          "rgba(245, 238, 252, 0)",
        ]}
        locations={[0, 0.38, 0.62, 0.84]}
        start={{ x: 0, y: 0.45 }}
        end={{ x: 1, y: 0.45 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Soft bottom fade into page SOFT_BACKGROUND behind overlapping search bar */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          "rgba(250, 247, 255, 0)",
          "rgba(250, 247, 255, 0.78)",
          homeTheme.colors.SOFT_BACKGROUND,
        ]}
        locations={[0.62, 0.86, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          styles.copyContainer,
          { paddingTop: topClearance + (height < 740 ? 4 : 8) },
        ]}
      >
        <View style={[styles.copyColumn, { maxWidth: compactWidth ? "62%" : 220 }]}>
          <Text
            style={[
              styles.title,
              compactWidth && { fontSize: 28, lineHeight: 32 },
            ]}
          >
            Sacred{"\n"}Jain Yatras
          </Text>
          <Text style={styles.subtitle}>
            Discover, book and travel to holy Jain pilgrimage destinations
          </Text>
          <View style={styles.underline} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: "100%",
    position: "relative",
    overflow: "hidden",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  copyContainer: {
    paddingHorizontal: 18,
    zIndex: 2,
  },
  copyColumn: {
    gap: 6,
  },
  title: {
    fontSize: 30,
    lineHeight: 34,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
    color: "#4C435C",
  },
  underline: {
    marginTop: 2,
    width: 28,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.ACCENT_PURPLE,
  },
});

