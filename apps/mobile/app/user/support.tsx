import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { CheckCircle2, FileText, Headphones, ShieldCheck } from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

export default function SupportScreen() {
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function send() {
    if (!body.trim()) {
      setError("Please describe how we can help before sending.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc("submit_complaint", { p_target_type: "other", p_target_id: null, p_body: body.trim() });
      setDone(true);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          style={s.scroll}
          contentContainerStyle={[
            s.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
          >
            <Text style={s.title}>Contact Support</Text>
            <Text style={s.subtitle}>
              Send a private message to JainVerse Admin for assistance or issue resolution.
            </Text>
          </LinearGradient>

          <View style={s.body}>
            <View style={s.noticeBanner}>
              <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.noticeText}>
                This opens a private support ticket reviewed by our Admin team. It is never posted publicly.
              </Text>
            </View>

            <Pressable
              onPress={() => router.push("/user/legal-policies")}
              style={({ pressed }) => [s.policyBtn, pressed && { opacity: 0.86 }]}
            >
              <FileText size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.policyBtnText}>View Legal & Policy Documents</Text>
            </Pressable>

            {done ? (
              <View style={s.successCard}>
                <View style={s.successIconBox}>
                  <CheckCircle2 size={24} strokeWidth={2} color={homeTheme.colors.SUCCESS} />
                </View>
                <Text style={s.successTitle}>Message received</Text>
                <Text style={s.successSub}>
                  Sent. Our Admin team can see it under complaints and moderation.
                </Text>
                <View style={s.successActions}>
                  <Pressable
                    onPress={() => setDone(false)}
                    style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.85 }]}
                  >
                    <Text style={s.secondaryBtnText}>Send another</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.back()}
                    style={({ pressed }) => [s.primaryBtnSmall, pressed && { opacity: 0.9 }]}
                  >
                    <Text style={s.primaryBtnText}>Back</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={s.card}>
                <View style={s.cardHeadRow}>
                  <View style={s.headIconBox}>
                    <Headphones size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.cardTitle}>How can we help?</Text>
                </View>

                <TextInput
                  value={body}
                  onChangeText={(text) => {
                    setBody(text);
                    if (error) setError(null);
                  }}
                  placeholder="Share details about your booking, payment, or account question…"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  multiline
                  textAlignVertical="top"
                  editable={!busy}
                  style={s.input}
                />

                {error ? (
                  <View style={s.errorBox}>
                    <Text style={s.errorText}>{error}</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={() => void send()}
                  disabled={busy}
                  style={({ pressed }) => [
                    s.primaryBtn,
                    busy && { opacity: 0.65 },
                    pressed && !busy && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Send support message"
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                  ) : (
                    <Text style={s.primaryBtnText}>Send</Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scrollContent: { flexGrow: 1 },
  heroHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 3,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E0D3F7",
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  policyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    height: 44,
  },
  policyBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  headIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    minHeight: 130,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: "#FAF9FD",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B42318",
  },
  primaryBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnSmall: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  successCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 22,
    alignItems: "center",
    gap: 8,
  },
  successIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ECFDF3",
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 15.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  successSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  successActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    marginTop: 6,
  },
});
