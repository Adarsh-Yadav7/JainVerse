import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef } from "react";
import {
  Animated,
  type DimensionValue,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import { adminColors, adminRadii, adminShadows } from "@/src/admin/theme";

const SHIMMER_WIDTH = 160;
const CARD_TITLE_WIDTHS: DimensionValue[] = ["58%", "70%", "52%", "64%"];
const CARD_SUB_WIDTHS: DimensionValue[] = ["40%", "48%", "36%", "44%"];

function ShimmerBone({
  width,
  height,
  radius = 8,
  progress,
}: {
  width: DimensionValue;
  height: number;
  radius?: number;
  progress: Animated.Value;
}) {
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-SHIMMER_WIDTH, 340],
  });

  return (
    <View style={[s.bone, { width, height, borderRadius: radius }]}>
      <Animated.View
        pointerEvents="none"
        style={[s.shimmerBand, { transform: [{ translateX }] }]}
      >
        <LinearGradient
          colors={[
            "rgba(255, 255, 255, 0)",
            "rgba(255, 255, 255, 0.78)",
            "rgba(255, 255, 255, 0)",
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

export type AdminSkeletonVariant = "cards" | "detail" | "rows";

export function AdminSkeleton({
  rows = 3,
  grid = false,
  variant = "cards",
}: {
  rows?: number;
  grid?: boolean;
  variant?: AdminSkeletonVariant;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1350,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [progress]);

  if (grid) {
    return (
      <View style={s.skelGrid}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={s.skelMetric}>
            <ShimmerBone width="44%" height={20} radius={7} progress={progress} />
            <ShimmerBone width="74%" height={11} radius={6} progress={progress} />
          </View>
        ))}
      </View>
    );
  }

  if (variant === "detail") {
    return (
      <View style={s.stack}>
        {/* Hero / Identity Summary Card */}
        <View style={s.skelCard}>
          <View style={s.cardTopRow}>
            <ShimmerBone width={50} height={50} radius={25} progress={progress} />
            <View style={s.titleStack}>
              <ShimmerBone width="62%" height={15} radius={7} progress={progress} />
              <ShimmerBone width="44%" height={11} radius={6} progress={progress} />
              <View style={s.pillRow}>
                <ShimmerBone width={66} height={20} radius={999} progress={progress} />
                <ShimmerBone width={58} height={20} radius={999} progress={progress} />
              </View>
            </View>
          </View>
          <View style={s.divider} />
          <View style={s.actionRow}>
            <View style={{ flex: 1 }}>
              <ShimmerBone width="100%" height={34} radius={11} progress={progress} />
            </View>
            <View style={{ flex: 1 }}>
              <ShimmerBone width="100%" height={34} radius={11} progress={progress} />
            </View>
          </View>
        </View>

        {/* Key-Value Details Card */}
        <View style={s.skelCard}>
          <ShimmerBone width="38%" height={13} radius={6} progress={progress} />
          <View style={s.kvList}>
            {[0, 1, 2].map((idx) => (
              <View
                key={idx}
                style={[s.kvRow, idx < 2 && s.kvDivider]}
              >
                <ShimmerBone width="30%" height={11} radius={5} progress={progress} />
                <ShimmerBone
                  width={idx === 1 ? "46%" : "36%"}
                  height={11}
                  radius={5}
                  progress={progress}
                />
              </View>
            ))}
          </View>
        </View>

        {/* Secondary Content Card */}
        <View style={s.skelCard}>
          <ShimmerBone width="46%" height={13} radius={6} progress={progress} />
          <ShimmerBone width="94%" height={11} radius={5} progress={progress} />
          <ShimmerBone width="72%" height={11} radius={5} progress={progress} />
        </View>
      </View>
    );
  }

  if (variant === "rows") {
    return (
      <View style={s.stack}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={s.rowCard}>
            <ShimmerBone width={32} height={32} radius={10} progress={progress} />
            <View style={s.titleStack}>
              <View style={s.rowTopLine}>
                <ShimmerBone
                  width={CARD_TITLE_WIDTHS[i % CARD_TITLE_WIDTHS.length]}
                  height={12}
                  radius={6}
                  progress={progress}
                />
                <ShimmerBone width={44} height={10} radius={5} progress={progress} />
              </View>
              <ShimmerBone width="82%" height={10} radius={5} progress={progress} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={s.stack}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={s.skelCard}>
          <View style={s.cardTopRow}>
            <ShimmerBone
              width={38}
              height={38}
              radius={i % 2 === 0 ? 19 : 12}
              progress={progress}
            />
            <View style={s.titleStack}>
              <ShimmerBone
                width={CARD_TITLE_WIDTHS[i % CARD_TITLE_WIDTHS.length]}
                height={13}
                radius={6}
                progress={progress}
              />
              <ShimmerBone
                width={CARD_SUB_WIDTHS[i % CARD_SUB_WIDTHS.length]}
                height={10}
                radius={5}
                progress={progress}
              />
            </View>
            <ShimmerBone width={62} height={22} radius={999} progress={progress} />
          </View>

          <View style={s.divider} />

          <View style={s.cardFooterRow}>
            <View style={s.metaGroup}>
              <ShimmerBone width={74} height={10} radius={5} progress={progress} />
              <ShimmerBone width={92} height={10} radius={5} progress={progress} />
            </View>
            <ShimmerBone width={56} height={24} radius={10} progress={progress} />
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  stack: { gap: 10 },
  bone: {
    backgroundColor: "#EFEAF8",
    overflow: "hidden",
    position: "relative",
  },
  shimmerBand: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: SHIMMER_WIDTH,
  },
  skelGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  skelMetric: {
    width: "48.3%",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.surface,
    padding: 13,
    gap: 8,
    ...adminShadows.card,
  },
  skelCard: {
    borderRadius: adminRadii.card,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.surface,
    padding: 14,
    gap: 11,
    ...adminShadows.card,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.surface,
    padding: 12,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  titleStack: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  rowTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#EFEBF7",
  },
  cardFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  metaGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  kvList: { gap: 2 },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
  },
  kvDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#EFEBF7",
  },
});
