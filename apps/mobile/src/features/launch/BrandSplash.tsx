import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/src/theme";

const WORDS = ["Discover", "Join", "Travel"] as const;

type BrandSplashProps = {
  onFinish: () => void;
};

export function BrandSplash({ onFinish }: BrandSplashProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const short = height < 720;
  const templeHeight = Math.round(Math.min(height * (short ? 0.3 : 0.36), width * 0.62));
  const logoWidth = Math.min(width * 0.5, short ? 156 : 196);
  const bottomInset = Math.max(insets.bottom, 8);

  const logo = useRef(new Animated.Value(0)).current;
  const title = useRef(new Animated.Value(0)).current;
  const subtitle = useRef(new Animated.Value(0)).current;
  const temple = useRef(new Animated.Value(28)).current;
  const templeOpacity = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const words = useRef(WORDS.map(() => new Animated.Value(0))).current;
  const finished = useRef(false);

  useEffect(() => {
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onFinish();
    };

    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(logo, {
          toValue: 1,
          duration: 720,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(temple, {
          toValue: 0,
          duration: 980,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(templeOpacity, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(title, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.stagger(
        260,
        words.map((value) =>
          Animated.timing(value, {
            toValue: 1,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ),
      ),
      Animated.timing(subtitle, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(520),
      Animated.timing(exit, {
        toValue: 0,
        duration: 460,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    sequence.start(({ finished: done }) => {
      if (done) finish();
    });
    const backup = setTimeout(finish, 5200);
    return () => {
      sequence.stop();
      clearTimeout(backup);
    };
  }, [exit, logo, onFinish, subtitle, temple, templeOpacity, title, words]);

  return (
    <Animated.View
      pointerEvents="auto"
      onLayout={() => {
        SplashScreen.hideAsync().catch(() => {});
      }}
      style={[styles.fill, { opacity: exit }]}
    >
      <LinearGradient
        colors={["#FFFEFB", "#FFF6EC", "#F8E6CF", "#E7F3E2"]}
        locations={[0, 0.38, 0.68, 1]}
        style={styles.fill}
      >
        <View style={[styles.copy, { paddingTop: insets.top + (short ? 8 : 20) }]}>
          <Animated.View
            style={{
              opacity: logo,
              transform: [
                {
                  scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }),
                },
                {
                  translateY: logo.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
                },
              ],
            }}
          >
            <Image
              source={require("../../../assets/brand-mark.png")}
              style={{ width: logoWidth, height: logoWidth * 0.62 }}
              contentFit="contain"
            />
          </Animated.View>

          <Animated.Text
            style={[
              styles.title,
              { fontSize: short ? 34 : 42, marginTop: short ? 6 : 12 },
              {
                opacity: title,
                transform: [
                  { translateY: title.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
                ],
              },
            ]}
          >
            JainVerse
          </Animated.Text>

          <View style={styles.wordRow}>
            {WORDS.map((word, index) => (
              <View key={word} style={styles.wordSlot}>
                {index > 0 ? (
                  <Animated.Text style={[styles.dotSep, { opacity: words[index] }]}>•</Animated.Text>
                ) : null}
                <Animated.Text
                  style={[
                    styles.word,
                    { fontSize: short ? 15 : 17 },
                    {
                      opacity: words[index],
                      transform: [
                        {
                          translateY: words[index].interpolate({
                            inputRange: [0, 1],
                            outputRange: [8, 0],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  {word}
                </Animated.Text>
              </View>
            ))}
          </View>

          <Animated.Text
            style={[
              styles.subtitle,
              {
                opacity: subtitle,
                transform: [
                  { translateY: subtitle.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
                ],
              },
            ]}
          >
            Group Trips & Travel
          </Animated.Text>
          <Animated.View style={[styles.goldLine, { opacity: subtitle }]} />
        </View>

        <View style={{ height: templeHeight + bottomInset, paddingBottom: bottomInset }}>
          <Animated.View
            style={{
              opacity: templeOpacity,
              transform: [{ translateY: temple }],
            }}
          >
            <Image
              source={require("../../../assets/temple.png")}
              style={{ width, height: templeHeight }}
              contentFit="contain"
              contentPosition="bottom center"
            />
          </Animated.View>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 30,
  },
  copy: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  title: {
    color: colors.purple,
    fontWeight: "700",
    fontFamily: "serif",
    letterSpacing: -0.4,
  },
  wordRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    flexWrap: "wrap",
  },
  wordSlot: {
    flexDirection: "row",
    alignItems: "center",
  },
  word: {
    color: "#241C33",
    fontWeight: "700",
  },
  dotSep: {
    color: colors.purple,
    fontSize: 16,
    marginHorizontal: 7,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 6,
    color: "#5E5870",
    fontSize: 16,
    fontWeight: "500",
  },
  goldLine: {
    marginTop: 10,
    width: 46,
    height: 3,
    borderRadius: 3,
    backgroundColor: colors.saffron,
  },
});
