import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

function parseTokensFromUrl(url: string | null): {
  accessToken?: string;
  refreshToken?: string;
  tokenHash?: string;
} {
  if (!url) return {};
  const fragmentIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  const rawParts: string[] = [];
  if (queryIndex !== -1) {
    rawParts.push(url.slice(queryIndex + 1, fragmentIndex !== -1 ? fragmentIndex : undefined));
  }
  if (fragmentIndex !== -1) {
    rawParts.push(url.slice(fragmentIndex + 1));
  }
  const params = new URLSearchParams(rawParts.join("&"));
  return {
    accessToken: params.get("access_token") ?? undefined,
    refreshToken: params.get("refresh_token") ?? undefined,
    tokenHash: params.get("token_hash") ?? undefined,
  };
}

export default function SetPasswordScreen() {
  const { refresh } = useSession();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    access_token?: string;
    refresh_token?: string;
    token_hash?: string;
  }>();
  const incomingUrl = Linking.useURL();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const fromUrl = parseTokensFromUrl(incomingUrl);
      const accessToken = params.access_token ?? fromUrl.accessToken;
      const refreshToken = params.refresh_token ?? fromUrl.refreshToken;
      const tokenHash = params.token_hash ?? fromUrl.tokenHash;

      try {
        if (accessToken && refreshToken) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr) throw sessErr;
          setSessionReady(true);
          return;
        }
        if (tokenHash) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (otpErr) throw otpErr;
          setSessionReady(true);
          return;
        }
        const { data } = await supabase.auth.getSession();
        setSessionReady(Boolean(data.session));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Invalid or expired setup link.");
      }
    })();
  }, [incomingUrl, params.access_token, params.refresh_token, params.token_hash]);

  async function savePassword() {
    setError(null);
    setStatusMessage(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw updErr;
      await refresh();
      setStatusMessage("Password updated. Redirecting…");
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={s.scroll}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 28 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={s.header}
          >
            <View style={s.topRow}>
              <Pressable
                onPress={() => router.replace("/login")}
                style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.78 }]}
                hitSlop={8}
              >
                <ArrowLeft size={16} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
                <Text style={s.backText}>Back to login</Text>
              </Pressable>
              <JainVerseMark size={22} />
            </View>

            <Text style={s.title}>Set password</Text>
            <Text style={s.subtitle}>
              Choose a strong password (at least 8 characters) for your JainVerse organiser or admin account.
            </Text>
          </LinearGradient>

          <View style={s.body}>
            {!sessionReady ? (
              <View style={s.card}>
                <View style={s.cardIconRow}>
                  <View style={s.iconBox}>
                    <KeyRound size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.cardTitle}>Setup link required</Text>
                </View>
                <Text style={s.mutedText}>
                  Open this screen using the one-time setup link shared by your JainVerse Admin, or sign in first.
                </Text>
              </View>
            ) : (
              <View style={s.card}>
                <View style={s.field}>
                  <Text style={s.label}>New password</Text>
                  <TextInput
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    placeholder="At least 8 characters"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    style={s.input}
                  />
                </View>

                <View style={s.field}>
                  <Text style={s.label}>Confirm password</Text>
                  <TextInput
                    secureTextEntry
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="Re-enter password"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    style={s.input}
                  />
                </View>

                <Pressable
                  onPress={() => void savePassword()}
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
                    <Text style={s.primaryBtnText}>Save password & continue</Text>
                  )}
                </Pressable>
              </View>
            )}

            {statusMessage ? (
              <View style={s.successBox}>
                <CheckCircle2 size={16} strokeWidth={2} color={homeTheme.colors.SUCCESS} />
                <Text style={s.successText}>{statusMessage}</Text>
              </View>
            ) : null}

            {error ? (
              <View style={s.errorBox}>
                <AlertCircle size={15} strokeWidth={2} color="#B42318" />
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F2FC" },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  header: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 8,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  backText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    marginTop: 4,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 13,
  },
  cardIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  iconBox: {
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
  mutedText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  field: { gap: 6 },
  label: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: "#FAF9FD",
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF3",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  successText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.SUCCESS,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FECDCA",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    color: "#B42318",
  },
});
