import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef } from "react";
import {
  Animated,
  type DimensionValue,
  Easing,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { homeTheme } from "@/src/theme";

const SHIMMER_WIDTH = 170;

function useShimmerProgress() {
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

  return progress;
}

export function ShimmerBone({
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
    outputRange: [-SHIMMER_WIDTH, 360],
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
            "rgba(255, 255, 255, 0.8)",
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

/** Branded initial screen loader replacing bare full-screen spinners. */
export function UserScreenLoader({ message = "Preparing your workspace…" }: { message?: string }) {
  const progress = useShimmerProgress();

  return (
    <LinearGradient
      colors={["#F7F3FD", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={s.fullScreen}
    >
      <View style={s.brandLoaderCard}>
        <JainVerseMark size={30} />
        <ShimmerBone width={168} height={6} radius={999} progress={progress} />
        <Text
          style={s.brandLoaderText}
          numberOfLines={2}
          textBreakStrategy="simple"
        >
          {message}
        </Text>
      </View>
    </LinearGradient>
  );
}

export function SearchYatraSkeleton({ count = 2 }: { count?: number }) {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={s.card}>
          <ShimmerBone width="100%" height={156} radius={12} progress={progress} />
          <View style={s.yatraBody}>
            <View style={s.spaceBetween}>
              <ShimmerBone width={i === 0 ? "64%" : "56%"} height={16} radius={7} progress={progress} />
              <ShimmerBone width={62} height={22} radius={999} progress={progress} />
            </View>
            <ShimmerBone width="44%" height={11} radius={6} progress={progress} />
            <ShimmerBone width="60%" height={11} radius={6} progress={progress} />
            <View style={s.divider} />
            <View style={s.spaceBetween}>
              <ShimmerBone width={84} height={15} radius={6} progress={progress} />
              <ShimmerBone width={92} height={30} radius={11} progress={progress} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ChatListSkeleton({ count = 4 }: { count?: number }) {
  const progress = useShimmerProgress();
  const titleWidths: DimensionValue[] = ["56%", "66%", "48%", "62%"];
  const msgWidths: DimensionValue[] = ["82%", "70%", "88%", "64%"];

  return (
    <View style={s.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={s.chatRowCard}>
          <ShimmerBone width={46} height={46} radius={23} progress={progress} />
          <View style={s.flexCol}>
            <View style={s.spaceBetween}>
              <ShimmerBone width={titleWidths[i % 4]} height={13} radius={6} progress={progress} />
              <ShimmerBone width={42} height={10} radius={5} progress={progress} />
            </View>
            <ShimmerBone width="40%" height={10} radius={5} progress={progress} />
            <ShimmerBone width={msgWidths[i % 4]} height={11} radius={5} progress={progress} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function NotificationListSkeleton({ count = 4 }: { count?: number }) {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={s.rowCard}>
          <ShimmerBone width={38} height={38} radius={12} progress={progress} />
          <View style={s.flexCol}>
            <View style={s.spaceBetween}>
              <ShimmerBone width="34%" height={10} radius={5} progress={progress} />
              <ShimmerBone width={46} height={10} radius={5} progress={progress} />
            </View>
            <ShimmerBone width={i % 2 === 0 ? "76%" : "68%"} height={13} radius={6} progress={progress} />
            <ShimmerBone width="88%" height={11} radius={5} progress={progress} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ProfilePageSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      <View style={s.card}>
        <View style={s.rowCenter}>
          <ShimmerBone width={56} height={56} radius={28} progress={progress} />
          <View style={s.flexCol}>
            <ShimmerBone width="58%" height={15} radius={7} progress={progress} />
            <ShimmerBone width="40%" height={11} radius={5} progress={progress} />
          </View>
        </View>
        <View style={s.divider} />
        <ShimmerBone width="100%" height={8} radius={999} progress={progress} />
      </View>

      <View style={s.card}>
        <View style={s.spaceBetween}>
          <ShimmerBone width="54%" height={14} radius={6} progress={progress} />
          <ShimmerBone width={70} height={22} radius={999} progress={progress} />
        </View>
        <ShimmerBone width="72%" height={11} radius={5} progress={progress} />
        <ShimmerBone width="48%" height={11} radius={5} progress={progress} />
      </View>

      <View style={s.card}>
        <View style={s.spaceBetween}>
          <ShimmerBone width="48%" height={14} radius={6} progress={progress} />
          <ShimmerBone width={62} height={22} radius={999} progress={progress} />
        </View>
        <ShimmerBone width="66%" height={11} radius={5} progress={progress} />
      </View>
    </View>
  );
}

export function YatraDetailSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={[s.stack, { paddingHorizontal: 18, paddingTop: 14 }]}>
      <ShimmerBone width="100%" height={220} radius={18} progress={progress} />

      <View style={s.card}>
        <View style={s.spaceBetween}>
          <ShimmerBone width="68%" height={19} radius={8} progress={progress} />
          <ShimmerBone width={74} height={24} radius={999} progress={progress} />
        </View>
        <ShimmerBone width="52%" height={12} radius={6} progress={progress} />
        <ShimmerBone width="44%" height={12} radius={6} progress={progress} />
        <View style={s.divider} />
        <View style={s.rowCenter}>
          <ShimmerBone width={42} height={42} radius={21} progress={progress} />
          <View style={s.flexCol}>
            <ShimmerBone width="50%" height={13} radius={6} progress={progress} />
            <ShimmerBone width="34%" height={10} radius={5} progress={progress} />
          </View>
        </View>
      </View>

      <View style={s.card}>
        <ShimmerBone width="38%" height={14} radius={6} progress={progress} />
        <ShimmerBone width="92%" height={11} radius={5} progress={progress} />
        <ShimmerBone width="82%" height={11} radius={5} progress={progress} />
        <ShimmerBone width="66%" height={11} radius={5} progress={progress} />
      </View>
    </View>
  );
}

export function OrganiserDetailSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={[s.stack, { paddingHorizontal: 18, paddingTop: 14 }]}>
      <View style={s.card}>
        <View style={s.rowCenter}>
          <ShimmerBone width={62} height={62} radius={31} progress={progress} />
          <View style={s.flexCol}>
            <ShimmerBone width="60%" height={17} radius={7} progress={progress} />
            <ShimmerBone width="42%" height={11} radius={5} progress={progress} />
            <View style={s.pillRow}>
              <ShimmerBone width={64} height={20} radius={999} progress={progress} />
              <ShimmerBone width={78} height={20} radius={999} progress={progress} />
            </View>
          </View>
        </View>
        <View style={s.divider} />
        <ShimmerBone width="94%" height={11} radius={5} progress={progress} />
        <ShimmerBone width="76%" height={11} radius={5} progress={progress} />
      </View>

      <View style={s.pillRow}>
        <ShimmerBone width={74} height={32} radius={999} progress={progress} />
        <ShimmerBone width={84} height={32} radius={999} progress={progress} />
        <ShimmerBone width={80} height={32} radius={999} progress={progress} />
      </View>

      <View style={s.card}>
        <ShimmerBone width="54%" height={14} radius={6} progress={progress} />
        <ShimmerBone width="78%" height={11} radius={5} progress={progress} />
        <ShimmerBone width="46%" height={11} radius={5} progress={progress} />
      </View>
    </View>
  );
}

export function ChatThreadSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={[s.stack, { paddingHorizontal: 16, paddingVertical: 18, gap: 14 }]}>
      {/* Incoming bubble */}
      <View style={[s.bubbleCard, s.bubbleLeft]}>
        <ShimmerBone width={86} height={11} radius={5} progress={progress} />
        <ShimmerBone width={190} height={13} radius={6} progress={progress} />
        <ShimmerBone width={120} height={12} radius={6} progress={progress} />
      </View>

      {/* Outgoing bubble */}
      <View style={[s.bubbleCard, s.bubbleRight]}>
        <ShimmerBone width={160} height={13} radius={6} progress={progress} />
        <ShimmerBone width={96} height={11} radius={5} progress={progress} />
      </View>

      {/* Incoming image bubble */}
      <View style={[s.bubbleCard, s.bubbleLeft]}>
        <ShimmerBone width={74} height={11} radius={5} progress={progress} />
        <ShimmerBone width={205} height={118} radius={12} progress={progress} />
        <ShimmerBone width={140} height={11} radius={5} progress={progress} />
      </View>

      {/* Outgoing bubble */}
      <View style={[s.bubbleCard, s.bubbleRight]}>
        <ShimmerBone width={180} height={13} radius={6} progress={progress} />
      </View>
    </View>
  );
}

export function GalleryViewerSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      <View style={s.card}>
        <ShimmerBone width="62%" height={18} radius={7} progress={progress} />
        <ShimmerBone width="44%" height={12} radius={5} progress={progress} />
      </View>
      <View style={s.card}>
        <ShimmerBone width="100%" height={200} radius={12} progress={progress} />
        <ShimmerBone width="60%" height={11} radius={5} progress={progress} />
      </View>
      <View style={s.card}>
        <ShimmerBone width="100%" height={200} radius={12} progress={progress} />
      </View>
    </View>
  );
}

export function PayDetailSkeleton() {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      <View style={s.card}>
        <ShimmerBone width="56%" height={16} radius={7} progress={progress} />
        <ShimmerBone width="34%" height={24} radius={8} progress={progress} />
        <ShimmerBone width="62%" height={11} radius={5} progress={progress} />
        <View style={s.divider} />
        <ShimmerBone width="100%" height={52} radius={12} progress={progress} />
        <View style={{ alignItems: "center", paddingVertical: 8 }}>
          <ShimmerBone width={190} height={190} radius={14} progress={progress} />
        </View>
      </View>
      <ShimmerBone width="100%" height={48} radius={14} progress={progress} />
    </View>
  );
}

export function HomeFeedCardSkeleton({ width }: { width?: number }) {
  const progress = useShimmerProgress();

  return (
    <View style={[s.card, width ? { width } : null]}>
      <View style={s.rowCenter}>
        <ShimmerBone width={34} height={34} radius={17} progress={progress} />
        <View style={s.flexCol}>
          <ShimmerBone width="46%" height={12} radius={6} progress={progress} />
          <ShimmerBone width="28%" height={10} radius={5} progress={progress} />
        </View>
      </View>
      <ShimmerBone width="100%" height={170} radius={12} progress={progress} />
      <ShimmerBone width="64%" height={13} radius={6} progress={progress} />
      <ShimmerBone width="40%" height={10} radius={5} progress={progress} />
    </View>
  );
}

export function CompactYatrasStripSkeleton({ cardWidth }: { cardWidth: number }) {
  const progress = useShimmerProgress();

  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {[0, 1, 2].map((idx) => (
        <View
          key={idx}
          style={[s.card, { width: cardWidth, padding: 0, overflow: "hidden", gap: 0 }]}
        >
          <ShimmerBone width="100%" height={92} radius={0} progress={progress} />
          <View style={{ padding: 10, gap: 6 }}>
            <ShimmerBone width="82%" height={12} radius={5} progress={progress} />
            <ShimmerBone width="64%" height={10} radius={5} progress={progress} />
            <ShimmerBone width="72%" height={10} radius={5} progress={progress} />
            <ShimmerBone width={58} height={20} radius={8} progress={progress} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function HomeModalRowsSkeleton({ count = 4 }: { count?: number }) {
  const progress = useShimmerProgress();

  return (
    <View style={s.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={s.rowCard}>
          <ShimmerBone width={40} height={40} radius={20} progress={progress} />
          <View style={s.flexCol}>
            <ShimmerBone width={i % 2 === 0 ? "58%" : "48%"} height={13} radius={6} progress={progress} />
            <ShimmerBone width="36%" height={10} radius={5} progress={progress} />
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  fullScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  brandLoaderCard: {
    width: "100%",
    maxWidth: 280,
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 24,
    borderRadius: 20,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 2,
  },
  brandLoaderText: {
    width: "100%",
    fontFamily: homeTheme.fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    color: homeTheme.colors.SECONDARY_TEXT,
    paddingVertical: 2,
  },
  stack: { gap: 12 },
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
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    gap: 10,
  },
  yatraBody: {
    gap: 8,
    paddingTop: 2,
  },
  chatRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 12,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  spaceBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  flexCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#EFEBF7",
  },
  bubbleCard: {
    borderRadius: 16,
    padding: 12,
    gap: 7,
    maxWidth: "82%",
    borderWidth: 1,
  },
  bubbleLeft: {
    alignSelf: "flex-start",
    backgroundColor: homeTheme.colors.WHITE,
    borderColor: homeTheme.colors.BORDER,
  },
  bubbleRight: {
    alignSelf: "flex-end",
    backgroundColor: "#F5F0FC",
    borderColor: "#E4D9F7",
  },
});
