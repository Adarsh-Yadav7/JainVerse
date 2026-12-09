import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NAVBAR_INNER_HEIGHT } from "@/src/features/home/TravellerHomeNavbar";
import { homeTheme } from "@/src/theme";

const TEMPLE_HERO_IMAGE = require("../../../assets/temple.png");

/**
 * Top sunrise/lavender hero banner sitting behind the transparent navbar,
 * pairing native deep-purple typography on the left with the marble temple on the right.
 */
export function HomeHeroSection() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const topClearance = insets.top + NAVBAR_INNER_HEIGHT;

  // Target ~36% of initial viewport height, adapting across compact and tall devices.
  const heroHeight = Math.round(
    Math.min(Math.max(height * 0.36, topClearance + 188), 356),
  );
  const compactWidth = width < 375;

  return (
    <View style={[styles.root, { height: heroHeight }]}>
      <LinearGradient
        colors={["#E8E0F8", "#F3EDFA", "#FAF0EA", homeTheme.colors.SOFT_BACKGROUND]}
        locations={[0, 0.38, 0.72, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Temple silhouette/artwork anchored bottom-right behind hero copy */}
      <View
        pointerEvents="none"
        style={[
          styles.templeWrap,
          {
            width: Math.round(width * 0.68),
            height: Math.round(heroHeight * 0.78),
          },
        ]}
      >
        <Image
          source={TEMPLE_HERO_IMAGE}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          contentPosition="bottom right"
        />
      </View>

      {/* Subtle left readability wash & soft bottom fade into SOFT_BACKGROUND */}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(244, 237, 252, 0.85)", "rgba(244, 237, 252, 0.35)", "rgba(244, 237, 252, 0)"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 0.72, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(250, 247, 255, 0)", "rgba(250, 247, 255, 0.75)", homeTheme.colors.SOFT_BACKGROUND]}
        locations={[0.55, 0.84, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          styles.copyContainer,
          { paddingTop: topClearance + (height < 720 ? 10 : 18) },
        ]}
      >
        <View style={[styles.copyColumn, { maxWidth: compactWidth ? "66%" : 232 }]}>
          <Text
            style={[
              styles.title,
              compactWidth && { fontSize: 28, lineHeight: 33 },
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
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  templeWrap: {
    position: "absolute",
    right: -10,
    bottom: 8,
  },
  copyContainer: {
    paddingHorizontal: 18,
    zIndex: 2,
  },
  copyColumn: {
    gap: 8,
  },
  title: {
    fontSize: 31,
    lineHeight: 36,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
    color: "#574E68",
  },
  underline: {
    marginTop: 4,
    width: 28,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.ACCENT_PURPLE,
  },
});

