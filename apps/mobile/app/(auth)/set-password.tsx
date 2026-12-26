import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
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
import { invoke } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

function parseTokensFromUrl(url: string | null): {
  accessToken?: string;
  refreshToken?: string;
  tokenHash?: string;
  errorDescription?: string;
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
    errorDescription:
      params.get("error_description") ?? params.get("error") ?? undefined,
  };
}

export default function SetPasswordScreen() {
  const { refresh } = useSession();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    access_token?: string;
    refresh_token?: string;
    token_hash?: string;
    error_description?: string;
    error?: string;
  }>();
  const incomingUrl = Linking.useURL();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [existingAccountEmail, setExistingAccountEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const initialUrl = await Linking.getInitialURL().catch(() => null);
      const fromUrl = parseTokensFromUrl(incomingUrl ?? initialUrl);
      const accessToken = params.access_token ?? fromUrl.accessToken;
      const refreshToken = params.refresh_token ?? fromUrl.refreshToken;
      const tokenHash = params.token_hash ?? fromUrl.tokenHash;
      const urlError =
        params.error_description ?? params.error ?? fromUrl.errorDescription;

      try {
        if (urlError) {
          if (!active) return;
          setSessionReady(false);
          setTargetEmail(null);
          setError(decodeURIComponent(urlError.replace(/\+/g, " ")));
          return;
        }
        if (accessToken && refreshToken) {
          const { data, error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr) throw sessErr;
          if (!active) return;
          setTargetEmail(data.user?.email ?? data.session?.user?.email ?? null);
          setExistingAccountEmail(null);
          setError(null);
          setSessionReady(true);
          return;
        }
        if (tokenHash) {
          const { data, error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (otpErr) throw otpErr;
          if (!active) return;
          setTargetEmail(data.user?.email ?? data.session?.user?.email ?? null);
          setExistingAccountEmail(null);
          setError(null);
          setSessionReady(true);
          return;
        }

        // Never reuse an unrelated signed-in session (e.g. Admin/Traveller) as a recovery session.
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setSessionReady(false);
        setTargetEmail(null);
        setExistingAccountEmail(data.session?.user?.email ?? null);
      } catch (err) {
        if (!active) return;
        setSessionReady(false);
        setTargetEmail(null);
        setError(err instanceof Error ? err.message : "Invalid or expired setup link.");
      }
    })();
    return () => {
      active = false;
    };
  }, [
    incomingUrl,
    params.access_token,
    params.refresh_token,
    params.token_hash,
    params.error_description,
    params.error,
  ]);

  async function requestResetLink() {
    if (requestBusy) return;
    Keyboard.dismiss();
    setError(null);
    setStatusMessage(null);
    const trimmed = requestEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid registered organiser or admin email address.");
      return;
    }

    setRequestBusy(true);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("Request timed out. Please check your connection and try again.")),
          15000,
        );
      });
      await Promise.race([
        invoke<{ sent: boolean }>("set-password", {
          action: "request_reset",
          email: trimmed,
        }),
        timeoutPromise,
      ]);
      setStatusMessage(
        `Password setup link sent to ${trimmed}. Open the link from your email to update your password.`,
      );
      setRequestEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send password setup link.");
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setRequestBusy(false);
    }
  }

  async function savePassword() {
    setError(null);
    setStatusMessage(null);
    if (!sessionReady || !targetEmail) {
      setError("Open a valid one-time setup link first before setting a password.");
      return;
    }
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
                <Text style={s.backText}>Back</Text>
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
                  <Text style={s.cardTitle}>Request password setup link</Text>
                </View>
                <Text style={s.mutedText}>
                  Enter your registered organiser or admin email address to receive a one-time
                  password setup link, or open the link already sent to your inbox.
                  {existingAccountEmail
                    ? ` (You are currently signed in as ${existingAccountEmail}; this screen will not overwrite your current account's password until you open the email link.)`
                    : ""}
                </Text>

                <View style={s.field}>
                  <Text style={s.label}>Registered email</Text>
                  <TextInput
                    value={requestEmail}
                    onChangeText={setRequestEmail}
                    placeholder="organiser@domain.com"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="send"
                    onSubmitEditing={() => void requestResetLink()}
                    style={s.input}
                  />
                </View>

                <Pressable
                  onPress={() => void requestResetLink()}
                  disabled={requestBusy}
                  style={({ pressed }) => [
                    s.primaryBtn,
                    requestBusy && { opacity: 0.65 },
                    pressed && !requestBusy && { opacity: 0.9 },
                  ]}
                >
                  {requestBusy ? (
                    <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                  ) : (
                    <Text style={s.primaryBtnText}>Send setup link to email</Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={s.card}>
                <View style={s.accountPill}>
                  <Text style={s.accountPillText}>
                    Setting password for: <Text style={s.accountPillEmail}>{targetEmail}</Text>
                  </Text>
                </View>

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
  accountPill: {
    backgroundColor: "#F2EDFA",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  accountPillText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  accountPillEmail: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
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
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#ECFDF3",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  successText: {
    flex: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    lineHeight: 18,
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
