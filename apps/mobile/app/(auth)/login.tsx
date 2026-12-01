import { toE164India } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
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
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

const SHIKHARJI_BANNER = require("../../assets/banners/shikharji.jpg");
const BRAND_MARK = require("../../assets/brand-mark.png");

type PublicLegalSettings = {
  terms?: string | null;
  privacy?: string | null;
};

export default function LoginScreen() {
  const { refresh } = useSession();
  const [mode, setMode] = useState<"phone" | "staff">("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [legalDocs, setLegalDocs] = useState<PublicLegalSettings | null>(null);
  const [legalModal, setLegalModal] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    void rpc<PublicLegalSettings>("get_public_settings")
      .then((data) => setLegalDocs(data))
      .catch(() => setLegalDocs(null));
  }, []);

  function handlePhoneChange(text: string) {
    const digitsOnly = text.replace(/\D/g, "").slice(0, 10);
    setPhone(digitsOnly);
    if (error) setError(null);
  }

  function continuePhone() {
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    const e164 = toE164India(digits);
    router.push({ pathname: "/otp", params: { phone: e164 } });
  }

  async function staffLogin() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setBusy(true);
    setError(null);
    const { data: signData, error: signError } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (signError) {
      setBusy(false);
      setError(signError.message);
      return;
    }

    const loadedProfile = await refresh(signData.session);
    setBusy(false);

    if (!loadedProfile) {
      setError("Could not load your account profile. Please try again.");
      return;
    }
    if (!loadedProfile.isActive) {
      setError("Your account is inactive or suspended. Please contact support.");
      return;
    }

    router.replace("/");
  }

  function openLegal(kind: "terms" | "privacy") {
    if (kind === "terms") {
      setLegalModal({
        title: "Terms of Service",
        body:
          legalDocs?.terms?.trim() ||
          "By using JainVerse, you agree to provide accurate traveller information, follow organiser yatra guidelines, and respect community conduct across all pilgrimages.",
      });
      return;
    }
    setLegalModal({
      title: "Privacy Policy",
      body:
        legalDocs?.privacy?.trim() ||
        "JainVerse collects only the details needed to verify your account, process Yatra requests, and coordinate confirmed group travel. Your phone number and private records are never shared publicly.",
    });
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
          {/* ── TOP BRANDING ─────────────────────────────────────────────── */}
          <View style={s.brandHeader}>
            <View style={s.brandRow}>
              <View style={s.logoWrap}>
                <Image source={BRAND_MARK} style={s.logoImg} contentFit="contain" />
              </View>
              <Text style={s.brandName}>JainVerse</Text>
            </View>

            <Text style={s.headline}>Your next spiritual journey begins here.</Text>
            <Text style={s.supporting}>
              Discover sacred Jain pilgrimage destinations and travel together with trusted
              organisers.
            </Text>
          </View>

          {/* ── COMPACT PILGRIMAGE VISUAL ────────────────────────────────── */}
          <View style={s.visualCard}>
            <Image source={SHIKHARJI_BANNER} style={StyleSheet.absoluteFill} contentFit="cover" />
            <LinearGradient
              colors={["transparent", "rgba(24, 10, 44, 0.72)"]}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.visualCaptionWrap}>
              <Text style={s.visualTag}>SACRED TIRTHS</Text>
              <Text style={s.visualCaption}>Shikharji · Palitana · Girnar · Ranakpur</Text>
            </View>
          </View>

          {/* ── AUTHENTICATION CARD ──────────────────────────────────────── */}
          {mode === "phone" ? (
            <View style={s.authCard}>
              <Text style={s.cardTitle}>Welcome to JainVerse</Text>
              <Text style={s.cardSubtitle}>
                Sign in or create your traveller account to explore Yatras.
              </Text>

              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Mobile Number</Text>
                <View style={[s.phoneRow, error ? s.inputErrorBorder : null]}>
                  <View style={s.countryBadge}>
                    <Text style={s.countryText}>🇮🇳 +91</Text>
                  </View>
                  <TextInput
                    value={phone}
                    onChangeText={handlePhoneChange}
                    placeholder="Enter your mobile number"
                    placeholderTextColor={colors.muted}
                    keyboardType="number-pad"
                    maxLength={10}
                    returnKeyType="done"
                    onSubmitEditing={continuePhone}
                    style={s.phoneInput}
                  />
                </View>
              </View>

              {error ? <Text style={s.errorText}>{error}</Text> : null}

              <Pressable
                onPress={continuePhone}
                style={({ pressed }) => [s.primaryBtn, pressed && s.primaryBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Continue with Mobile"
              >
                <Text style={s.primaryBtnText}>Continue with Mobile</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.authCard}>
              <View style={s.staffHeaderRow}>
                <Text style={s.cardTitle}>Organiser / Admin Login</Text>
                <Pressable
                  onPress={() => {
                    setMode("phone");
                    setError(null);
                  }}
                  hitSlop={8}
                >
                  <Text style={s.backLink}>Traveller Login</Text>
                </Pressable>
              </View>
              <Text style={s.cardSubtitle}>
                Sign in with your assigned staff email and password. Organiser accounts are created
                by an admin.
              </Text>

              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Email Address</Text>
                <TextInput
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    if (error) setError(null);
                  }}
                  placeholder="name@jainyatra.app"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  returnKeyType="next"
                  style={s.textInput}
                />
              </View>

              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  returnKeyType="done"
                  onSubmitEditing={() => void staffLogin()}
                  style={s.textInput}
                />
              </View>

              {error ? <Text style={s.errorText}>{error}</Text> : null}

              <Pressable
                onPress={() => void staffLogin()}
                disabled={busy}
                style={({ pressed }) => [
                  s.primaryBtn,
                  busy && s.btnDisabled,
                  pressed && !busy && s.primaryBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Sign in as Organiser or Admin"
              >
                {busy ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={s.primaryBtnText}>Sign In</Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => router.push("/set-password")}
                style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Set password from invite link"
              >
                <Text style={s.secondaryBtnText}>Set password from invite link</Text>
              </Pressable>
            </View>
          )}

          {/* ── SECONDARY STAFF ENTRY ────────────────────────────────────── */}
          {mode === "phone" ? (
            <Pressable
              onPress={() => {
                setMode("staff");
                setError(null);
              }}
              style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="Organiser or Admin Login"
            >
              <Text style={s.secondaryBtnText}>Organiser / Admin Login</Text>
            </Pressable>
          ) : null}

          {/* ── LEGAL FOOTER ─────────────────────────────────────────────── */}
          <View style={s.footer}>
            <Text style={s.footerText}>
              By continuing, you agree to our{" "}
              <Text style={s.footerLink} onPress={() => openLegal("terms")}>
                Terms of Service
              </Text>{" "}
              and{" "}
              <Text style={s.footerLink} onPress={() => openLegal("privacy")}>
                Privacy Policy
              </Text>
              .
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── LEGAL MODAL ──────────────────────────────────────────────────── */}
      <Modal
        visible={Boolean(legalModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setLegalModal(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setLegalModal(null)}>
          <Pressable style={s.modalCard} onPress={() => undefined}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{legalModal?.title}</Text>
              <Pressable onPress={() => setLegalModal(null)} hitSlop={8}>
                <Text style={s.modalClose}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              <Text style={s.modalBody}>{legalModal?.body}</Text>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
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
    justifyContent: "space-between",
    gap: 16,
  },

  // Branding
  brandHeader: {
    gap: 6,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  logoWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: "#E4D5F5",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoImg: {
    width: 28,
    height: 28,
  },
  brandName: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.purpleDark,
    letterSpacing: -0.3,
  },
  headline: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.4,
  },
  supporting: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: colors.muted,
  },

  // Pilgrimage visual
  visualCard: {
    height: 124,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.purpleDark,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: "flex-end",
  },
  visualCaptionWrap: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 2,
  },
  visualTag: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    color: "rgba(255,255,255,0.8)",
  },
  visualCaption: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },

  // Auth card
  authCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 12,
    shadowColor: "#21182B",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
  staffHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  backLink: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.purple,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    marginTop: -4,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  phoneRow: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 10,
    gap: 10,
  },
  inputErrorBorder: {
    borderColor: colors.danger,
  },
  countryBadge: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  countryText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  phoneInput: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: "600",
    color: colors.ink,
    paddingVertical: 10,
  },
  textInput: {
    minHeight: 48,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: colors.ink,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.danger,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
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

  // Secondary staff button
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: "#DFCAF6",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryBtnPressed: {
    opacity: 0.85,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.purpleDark,
  },

  // Footer
  footer: {
    paddingTop: 4,
    paddingHorizontal: 8,
  },
  footerText: {
    fontSize: 12,
    lineHeight: 17.5,
    color: colors.muted,
    textAlign: "center",
  },
  footerLink: {
    color: colors.purple,
    fontWeight: "700",
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(33, 24, 43, 0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  modalClose: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.purple,
  },
  modalBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.muted,
  },
});
