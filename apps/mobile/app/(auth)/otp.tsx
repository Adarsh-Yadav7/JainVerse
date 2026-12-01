import { router, useLocalSearchParams } from "expo-router";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { invoke, rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

const RESEND_COOLDOWN_SECONDS = 30;

export default function OtpScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { refresh } = useSession();
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [devHint, setDevHint] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    void rpc<{ allow_dev_otp?: boolean }>("get_public_settings")
      .then((settings) => setDevHint(Boolean(settings?.allow_dev_otp)))
      .catch(() => setDevHint(false));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function verify() {
    const cleanOtp = otp.trim();
    if (cleanOtp.length < 4) {
      setError("Please enter the verification code.");
      return;
    }

    setBusy(true);
    setError(null);
    setInfoMsg(null);
    try {
      const session = await invoke<{ access_token: string; refresh_token: string }>(
        "dev-phone-signin",
        {
          phone,
          otp: cleanOtp,
        },
      );
      const { data: sessData, error: sessionError } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (sessionError) throw new Error(sessionError.message);
      const loadedProfile = await refresh(sessData.session);
      if (!loadedProfile) {
        throw new Error("Could not load your profile. Please try again.");
      }
      if (!loadedProfile.isActive) {
        throw new Error("Your account is inactive or suspended. Please contact support.");
      }
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the code.");
    } finally {
      setBusy(false);
    }
  }

  function handleResend() {
    if (cooldown > 0) return;
    setError(null);
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setInfoMsg(
      devHint
        ? `Use the active verification code for ${phone}.`
        : `A new verification code has been requested for ${phone}.`,
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={s.flex}
          contentContainerStyle={s.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.topBar}>
            <Pressable
              onPress={() => router.back()}
              style={s.backPill}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Change phone number"
            >
              <Text style={s.backPillText}>← Change number</Text>
            </Pressable>
          </View>

          <View style={s.card}>
            <Text style={s.title}>Verify your mobile</Text>
            <Text style={s.subtitle}>
              Enter the one-time code for <Text style={s.phoneHighlight}>{phone}</Text>
            </Text>

            {devHint ? (
              <View style={s.hintBox}>
                <Text style={s.hintText}>
                  Development OTP is enabled on this project (default code: 123456).
                </Text>
              </View>
            ) : null}

            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>One-time code</Text>
              <TextInput
                value={otp}
                onChangeText={(v) => {
                  setOtp(v.replace(/\D/g, "").slice(0, 6));
                  if (error) setError(null);
                }}
                placeholder="Enter 6-digit OTP"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                maxLength={6}
                returnKeyType="done"
                onSubmitEditing={() => void verify()}
                style={s.otpInput}
              />
            </View>

            {error ? <Text style={s.errorText}>{error}</Text> : null}
            {infoMsg ? <Text style={s.infoText}>{infoMsg}</Text> : null}

            <Pressable
              onPress={() => void verify()}
              disabled={busy}
              style={({ pressed }) => [
                s.primaryBtn,
                busy && s.btnDisabled,
                pressed && !busy && s.primaryBtnPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Verify OTP"
            >
              {busy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={s.primaryBtnText}>Verify & Continue</Text>
              )}
            </Pressable>

            <View style={s.resendRow}>
              <Text style={s.resendLabel}>Didn’t receive the code?</Text>
              <Pressable onPress={handleResend} disabled={cooldown > 0} hitSlop={8}>
                <Text style={[s.resendAction, cooldown > 0 && s.resendDisabled]}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 18,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
  },
  backPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 14,
    shadowColor: "#21182B",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.muted,
    marginTop: -6,
  },
  phoneHighlight: {
    fontWeight: "700",
    color: colors.purpleDark,
  },
  hintBox: {
    backgroundColor: colors.purpleSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#E4D5F5",
  },
  hintText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.purpleDark,
    lineHeight: 17,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  otpInput: {
    minHeight: 52,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 4,
    color: colors.ink,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.danger,
  },
  infoText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.success,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnPressed: {
    backgroundColor: colors.purpleDark,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.white,
  },
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 2,
  },
  resendLabel: {
    fontSize: 12.5,
    color: colors.muted,
  },
  resendAction: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.purple,
  },
  resendDisabled: {
    color: colors.muted,
  },
});
