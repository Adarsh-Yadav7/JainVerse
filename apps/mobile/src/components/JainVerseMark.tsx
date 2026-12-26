import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { homeTheme } from "@/src/theme";

type Props = {
  size?: number;
};

/** Crisp lotus brand mark and JainVerse wordmark matching the Traveller Home navbar. */
export function JainVerseMark({ size = 28 }: Props) {
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="JainVerse">
      <Svg width={size} height={size * 0.78} viewBox="0 0 36 28" fill="none">
        <Path
          d="M18 3C15.1 8.5 14.3 14.2 18 21.2C21.7 14.2 20.9 8.5 18 3Z"
          stroke={homeTheme.colors.PRIMARY_PURPLE}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M18 21.2C13.2 16.8 9.7 12.2 8.4 7.4C7.9 13.7 11.4 19.3 18 21.2Z"
          stroke={homeTheme.colors.PRIMARY_PURPLE}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M18 21.2C22.8 16.8 26.3 12.2 27.6 7.4C28.1 13.7 24.6 19.3 18 21.2Z"
          stroke={homeTheme.colors.PRIMARY_PURPLE}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M18 22.4C11.6 21.6 6.2 18.8 3.2 14.2C4.6 20.8 10.6 25 18 25C25.4 25 31.4 20.8 32.8 14.2C29.8 18.8 24.4 21.6 18 22.4Z"
          stroke={homeTheme.colors.PRIMARY_PURPLE}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text
        style={styles.wordmark}
        numberOfLines={1}
        textBreakStrategy="simple"
      >
        JainVerse
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  wordmark: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: homeTheme.fonts.bold,
    color: homeTheme.colors.DEEP_PURPLE,
    flexShrink: 0,
    paddingRight: 2,
  },
});

