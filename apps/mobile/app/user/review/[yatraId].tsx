import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Star } from "lucide-react-native";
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

export default function ReviewScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function save() {
    if (!yatraId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await rpc("submit_review", {
        p_yatra_id: yatraId,
        p_rating: rating,
        p_body: body.trim(),
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the review.");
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
            <Text style={s.title}>Review this Yatra</Text>
            <Text style={s.subtitle}>
              Share your experience to help fellow community travellers.
            </Text>
          </LinearGradient>

          <View style={s.body}>
            <View style={s.card}>
              <Text style={s.fieldLabel}>Your rating</Text>
              <View style={s.starsRow}>
                {[1, 2, 3, 4, 5].map((value) => {
                  const active = value <= rating;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => setRating(value)}
                      style={[s.starBtn, active && s.starBtnActive]}
                    >
                      <Star
                        size={22}
                        strokeWidth={1.9}
                        color={active ? homeTheme.colors.PRIMARY_PURPLE : homeTheme.colors.SECONDARY_TEXT}
                        fill={active ? homeTheme.colors.PRIMARY_PURPLE : "transparent"}
                      />
                    </Pressable>
                  );
                })}
              </View>

              <Text style={s.fieldLabel}>Comments (optional)</Text>
              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder="Share how the Yatra and organiser experience felt…"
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
                onPress={() => void save()}
                disabled={busy}
                style={({ pressed }) => [
                  s.primaryBtn,
                  busy && { opacity: 0.65 },
                  pressed && !busy && { opacity: 0.9 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.primaryBtnText}>Submit review</Text>
                )}
              </Pressable>
            </View>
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
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 12,
  },
  fieldLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  starBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  starBtnActive: {
    borderColor: "#D6C5F5",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  input: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: "#FAF9FD",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    padding: 10,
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
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});
