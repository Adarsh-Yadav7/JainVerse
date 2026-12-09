import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, Rect, Stop } from "react-native-svg";
import { NAVBAR_INNER_HEIGHT } from "@/src/features/home/TravellerHomeNavbar";
import { homeTheme } from "@/src/theme";

export type HomeHeroSectionProps = {
  topClearance?: number;
};

export function HomeHeroSection({ topClearance }: HomeHeroSectionProps) {
  const insets = useSafeAreaInsets();
  const resolvedTop = topClearance ?? insets.top + NAVBAR_INNER_HEIGHT + 12;

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={["#F6F2FC", "#EFE8FA", "#EAE1F7"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Soft mountain landscape with subtle Jain temple silhouette */}
      <View style={styles.illustrationWrap} pointerEvents="none">
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 390 150"
          preserveAspectRatio="xMaxYMax meet"
        >
          <Defs>
            <SvgLinearGradient id="sunGlow" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
              <Stop offset="100%" stopColor="#E6DCFA" stopOpacity="0.2" />
            </SvgLinearGradient>
            <SvgLinearGradient id="farMountain" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#D7C8F2" stopOpacity="0.55" />
              <Stop offset="100%" stopColor="#E5DCF7" stopOpacity="0.25" />
            </SvgLinearGradient>
            <SvgLinearGradient id="midMountain" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#C1ACE8" stopOpacity="0.58" />
              <Stop offset="100%" stopColor="#DDD2F5" stopOpacity="0.35" />
            </SvgLinearGradient>
            <SvgLinearGradient id="nearMountain" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#9A7CD6" stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#C9B7EE" stopOpacity="0.28" />
            </SvgLinearGradient>
            <SvgLinearGradient id="templeFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#6845B8" stopOpacity="0.72" />
              <Stop offset="100%" stopColor="#4A2F8A" stopOpacity="0.82" />
            </SvgLinearGradient>
          </Defs>

          {/* Soft sunrise halo */}
          <Circle cx="304" cy="48" r="28" fill="url(#sunGlow)" />
          <Circle cx="304" cy="48" r="15" fill="#FFFFFF" fillOpacity="0.62" />

          {/* Far mountain range */}
          <Path
            d="M 0 124 Q 58 84 126 102 T 248 84 T 390 96 L 390 150 L 0 150 Z"
            fill="url(#farMountain)"
          />

          {/* Mid mountain range */}
          <Path
            d="M 0 132 Q 74 98 152 114 T 274 98 Q 332 82 390 108 L 390 150 L 0 150 Z"
            fill="url(#midMountain)"
          />

          {/* Subtle Jain Temple Silhouette nestled on the right ridge */}
          {/* Kalash & spire */}
          <Path
            d="M 304 38 L 304 45"
            stroke="#5B3AA8"
            strokeWidth="1.5"
            strokeOpacity="0.72"
            strokeLinecap="round"
          />
          <Circle cx="304" cy="46" r="2" fill="#5B3AA8" fillOpacity="0.72" />
          {/* Main Shikhara */}
          <Path
            d="M 304 48 C 299 58 295 68 294 80 L 314 80 C 313 68 309 58 304 48 Z"
            fill="url(#templeFill)"
          />
          {/* Left & Right Mandapa Domes */}
          <Path
            d="M 286 80 C 286 72 291 67 295 67 C 298 67 301 72 301 80 Z"
            fill="#6845B8"
            fillOpacity="0.56"
          />
          <Path
            d="M 307 80 C 307 72 310 67 313 67 C 317 67 322 72 322 80 Z"
            fill="#6845B8"
            fillOpacity="0.56"
          />
          {/* Temple Base & Arches */}
          <Rect x="282" y="80" width="44" height="16" rx="1.5" fill="#4A2F8A" fillOpacity="0.68" />
          <Path
            d="M 290 96 L 290 88 C 290 85 294 85 294 88 L 294 96 Z M 301 96 L 301 86 C 301 83 307 83 307 86 L 307 96 Z M 314 96 L 314 88 C 314 85 318 85 318 88 L 318 96 Z"
            fill="#EFE8FA"
            fillOpacity="0.85"
          />

          {/* Foreground soft hill */}
          <Path
            d="M 0 140 Q 94 114 198 128 T 390 112 L 390 150 L 0 150 Z"
            fill="url(#nearMountain)"
          />
        </Svg>
      </View>

      {/* Bottom fade so search bar sits cleanly over the hero edge */}
      <LinearGradient
        colors={["rgba(246, 242, 252, 0)", "rgba(255, 255, 255, 0.72)"]}
        style={styles.bottomFade}
        pointerEvents="none"
      />

      <View style={[styles.content, { paddingTop: resolvedTop }]}>
        <Text style={styles.title}>Journeys That Bring Us Together</Text>
        <Text style={styles.tagline}>Explore. Experience. Connect.</Text>
        <Text style={styles.subtitle}>
          {"Discover meaningful journeys and\ngroup experiences curated for\nthe community."}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    position: "relative",
    overflow: "hidden",
    justifyContent: "flex-start",
  },
  illustrationWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "62%",
  },
  bottomFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 40,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    maxWidth: "88%",
  },
  title: {
    fontSize: 22,
    lineHeight: 27,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.35,
  },
  tagline: {
    marginTop: 4,
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
    letterSpacing: 0.1,
  },
  subtitle: {
    marginTop: 5,
    fontSize: 12.5,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
});
