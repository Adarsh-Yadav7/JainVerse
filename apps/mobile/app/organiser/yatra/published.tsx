import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, Check, Clock, Settings2 } from "lucide-react-native";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { homeTheme } from "@/src/theme";

export default function YatraPublishedScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const params = useLocalSearchParams<{
    id?: string;
    name?: string;
    startingCity?: string;
    destination?: string;
    departureDate?: string;
    returnDate?: string;
    seats?: string;
    price?: string;
    status?: string;
  }>();

  const isPendingReview = params.status === "pending_review";
  const yatraName = params.name?.trim() || "Your Yatra";
  const routeText =
    params.startingCity && params.destination
      ? `${params.startingCity} -> ${params.destination}`
      : params.destination || "";
  const datesText =
    params.departureDate && params.returnDate
      ? `${params.departureDate} to ${params.returnDate}`
      : params.departureDate || "";

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.heroWrap, { paddingTop: navbarHeight + 24 }]}
        >
          <View style={[styles.outerRing, isPendingReview && styles.outerRingPending]}>
            <View style={[styles.innerBadge, isPendingReview && styles.innerBadgePending]}>
              {isPendingReview ? (
                <Clock size={30} color={homeTheme.colors.WHITE} strokeWidth={2.3} />
              ) : (
                <Check size={32} color={homeTheme.colors.WHITE} strokeWidth={2.6} />
              )}
            </View>
          </View>

          <View style={styles.eyebrowPill}>
            <Text style={styles.eyebrow}>
              {isPendingReview ? "SUBMITTED FOR REVIEW" : "YATRA PUBLISHED"}
            </Text>
          </View>

          <Text style={styles.title}>
            {isPendingReview ? "Submitted Successfully!" : "Congratulations!"}
          </Text>
          <Text style={styles.subtitle}>
            {isPendingReview
              ? `${yatraName} has been submitted for admin approval. It will appear to travellers once approved.`
              : `${yatraName} is now live! Travellers can discover it, view details, and send interest requests.`}
          </Text>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryHeading}>Yatra Summary</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Yatra Name</Text>
              <Text style={styles.rowValue} numberOfLines={2}>
                {yatraName}
              </Text>
            </View>
            {routeText ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Route</Text>
                <Text style={styles.rowValue}>{routeText}</Text>
              </View>
            ) : null}
            {datesText ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Travel Dates</Text>
                <Text style={styles.rowValue}>{datesText}</Text>
              </View>
            ) : null}
            {params.seats ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Total Seats</Text>
                <Text style={styles.rowValue}>{params.seats}</Text>
              </View>
            ) : null}
            {params.price ? (
              <View style={[styles.row, styles.rowLast]}>
                <Text style={styles.rowLabel}>Package Price</Text>
                <Text style={styles.priceValue}>
                  ₹{Number(params.price).toLocaleString("en-IN")} / person
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={() => router.replace("/organiser/home")}
              style={({ pressed }) => [styles.doneBtn, pressed && styles.doneBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="Done, go back to Home"
            >
              <Text style={styles.doneBtnText}>Done</Text>
              <ArrowRight size={18} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
            </Pressable>

            {params.id ? (
              <Pressable
                onPress={() =>
                  router.replace({
                    pathname: "/organiser/yatra/[id]",
                    params: { id: params.id! },
                  })
                }
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.secondaryBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Manage Yatra"
              >
                <Settings2 size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                <Text style={styles.secondaryBtnText}>Manage Yatra</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar backdropOpacity={backdropOpacity} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  heroWrap: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    alignItems: "center",
    gap: 8,
  },
  outerRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#E8F7EF",
    borderWidth: 1,
    borderColor: "#BFEAD2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  outerRingPending: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "#DACDF7",
  },
  innerBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: homeTheme.colors.SUCCESS,
    alignItems: "center",
    justifyContent: "center",
  },
  innerBadgePending: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  eyebrowPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2D6FA",
  },
  eyebrow: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 27,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  body: {
    paddingHorizontal: 18,
    gap: 16,
  },
  summaryCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 2,
  },
  summaryHeading: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F2EFF6",
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowLabel: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  rowValue: {
    flex: 1,
    textAlign: "right",
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  priceValue: {
    flex: 1,
    textAlign: "right",
    fontFamily: homeTheme.fonts.bold,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  actions: {
    gap: 10,
  },
  doneBtn: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  doneBtnPressed: {
    backgroundColor: homeTheme.colors.DEEP_PURPLE,
  },
  doneBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryBtnPressed: {
    opacity: 0.85,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
