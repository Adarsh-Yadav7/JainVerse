import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/src/theme";

export default function YatraPublishedScreen() {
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
      ? `${params.startingCity} → ${params.destination}`
      : params.destination || "";
  const datesText =
    params.departureDate && params.returnDate
      ? `${params.departureDate} to ${params.returnDate}`
      : params.departureDate || "";

  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      <ScrollView
        style={s.flex}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.heroWrap}>
          <View style={s.outerRing}>
            <View style={s.innerBadge}>
              <Text style={s.checkMark}>✓</Text>
            </View>
          </View>

          <Text style={s.eyebrow}>
            {isPendingReview ? "SUBMITTED FOR REVIEW" : "YATRA PUBLISHED"}
          </Text>
          <Text style={s.title}>
            {isPendingReview ? "Submitted Successfully!" : "Congratulations!"}
          </Text>
          <Text style={s.subtitle}>
            {isPendingReview
              ? `${yatraName} has been submitted for admin approval. It will appear to travellers once approved.`
              : `${yatraName} is now live! Travellers can discover it, view details, and send interest requests.`}
          </Text>
        </View>

        <View style={s.summaryCard}>
          <Text style={s.summaryHeading}>Yatra Summary</Text>
          <View style={s.row}>
            <Text style={s.rowLabel}>Yatra Name</Text>
            <Text style={s.rowValue} numberOfLines={2}>
              {yatraName}
            </Text>
          </View>
          {routeText ? (
            <View style={s.row}>
              <Text style={s.rowLabel}>Route</Text>
              <Text style={s.rowValue}>{routeText}</Text>
            </View>
          ) : null}
          {datesText ? (
            <View style={s.row}>
              <Text style={s.rowLabel}>Travel Dates</Text>
              <Text style={s.rowValue}>{datesText}</Text>
            </View>
          ) : null}
          {params.seats ? (
            <View style={s.row}>
              <Text style={s.rowLabel}>Total Seats</Text>
              <Text style={s.rowValue}>{params.seats}</Text>
            </View>
          ) : null}
          {params.price ? (
            <View style={[s.row, s.rowLast]}>
              <Text style={s.rowLabel}>Package Price</Text>
              <Text style={s.priceValue}>
                ₹{Number(params.price).toLocaleString("en-IN")} / person
              </Text>
            </View>
          ) : null}
        </View>

        <View style={s.actions}>
          <Pressable
            onPress={() => router.replace("/organiser/home")}
            style={({ pressed }) => [s.doneBtn, pressed && s.doneBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel="Done, go back to Home"
          >
            <Text style={s.doneBtnText}>Done</Text>
          </Pressable>

          {params.id ? (
            <Pressable
              onPress={() =>
                router.replace({
                  pathname: "/organiser/yatra/[id]",
                  params: { id: params.id! },
                })
              }
              style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="Manage Yatra"
            >
              <Text style={s.secondaryBtnText}>Manage Yatra</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 28,
    justifyContent: "center",
    gap: 24,
  },
  heroWrap: {
    alignItems: "center",
    gap: 10,
  },
  outerRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: "#BBE5CA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  innerBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  checkMark: {
    fontSize: 32,
    fontWeight: "800",
    color: colors.white,
    lineHeight: 36,
  },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: "800",
    letterSpacing: 1.1,
    color: colors.purple,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.5,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
    shadowColor: "#21182B",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1,
  },
  summaryHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.purpleDark,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
  },
  rowValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  priceValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  actions: {
    gap: 10,
  },
  doneBtn: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnPressed: {
    backgroundColor: colors.purpleDark,
  },
  doneBtnText: {
    fontSize: 15.5,
    fontWeight: "800",
    color: colors.white,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: "#E0CEF6",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnPressed: {
    opacity: 0.85,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.purpleDark,
  },
});
