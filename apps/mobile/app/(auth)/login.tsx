import { toE164India } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Calendar, MessageCircle, Mountain, UsersRound } from "lucide-react-native";
import { Fragment, useState } from "react";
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
import Svg, { Path } from "react-native-svg";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors, homeTheme } from "@/src/theme";

const BRAND_MARK = require("../../assets/brand-mark.png");

const HIGHLIGHTS = [
  { key: "trips", label: "Trips &\nYatras", Icon: Mountain },
  { key: "connections", label: "Good\nConnections", Icon: UsersRound },
  { key: "chat", label: "Connect\n& Chat", Icon: MessageCircle },
  { key: "events", label: "Events &\nMeetups", Icon: Calendar },
] as const;

export default function LoginScreen() {
  const { refresh } = useSession();
  const [mode, setMode] = useState<"phone" | "staff">("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    router.push({
      pathname: "/legal-document",
      params: { key: kind === "terms" ? "terms_conditions" : "privacy_policy" },
    });
  }

  const isStaff = mode === "staff";

  return (
    <View style={s.root}>
      <LinearGradient
        colors={["#FFFFFF", "#FFFFFF", "#F8F4FD"]}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={s.waveWrap} pointerEvents="none">
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 390 100"
          preserveAspectRatio="none"
        >
          <Path
            d="M0 44 Q98 8 196 42 T390 28 L390 100 L0 100 Z"
            fill="rgba(229, 217, 248, 0.55)"
          />
          <Path
            d="M0 62 Q120 96 245 48 T390 56 L390 100 L0 100 Z"
            fill="rgba(221, 206, 246, 0.65)"
          />
        </Svg>
      </View>

      <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={s.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            style={s.flex}
            contentContainerStyle={[s.scrollContent, isStaff && s.scrollContentStaff]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* ── CENTERED BRAND HERO ────────────────────────────────────── */}
            <View style={[s.hero, isStaff && s.heroStaff]}>
              <Image
                source={BRAND_MARK}
                style={[s.logoImg, isStaff && s.logoImgStaff]}
                contentFit="contain"
                accessibilityLabel="JainVerse logo"
              />
              <Text
                style={[s.brandName, isStaff && s.brandNameStaff]}
                numberOfLines={1}
                textBreakStrategy="simple"
              >
                JainVerse
              </Text>
              <Text style={[s.tagline, isStaff && s.taglineStaff]}>
                A Connected Jain Community
              </Text>
              {!isStaff ? (
                <Text style={s.supporting}>
                  Discover memorable destinations and travel together with trusted organisers.
                </Text>
              ) : null}
            </View>

            {/* ── COMMUNITY HIGHLIGHTS ───────────────────────────────────── */}
            <View style={s.highlightsRow}>
              {HIGHLIGHTS.map(({ key, label, Icon }, index) => (
                <Fragment key={key}>
                  {index > 0 ? (
                    <View style={[s.highlightDivider, isStaff && s.highlightDividerStaff]} />
                  ) : null}
                  <View style={[s.highlightCard, isStaff && s.highlightCardStaff]}>
                    <Icon
                      size={isStaff ? 18 : 22}
                      color="#4A217B"
                      strokeWidth={1.85}
                    />
                    <Text
                      style={[s.highlightLabel, isStaff && s.highlightLabelStaff]}
                      textBreakStrategy="simple"
                    >
                      {label}
                    </Text>
                  </View>
                </Fragment>
              ))}
            </View>

            {/* ── AUTHENTICATION CARD ────────────────────────────────────── */}
            {!isStaff ? (
              <View style={s.authCard}>
                <View style={s.cardHeader}>
                  <Text style={s.cardTitle}>Continue with Mobile</Text>
                  <Text style={s.cardSubtitle}>
                    Sign in or create your traveller account
                  </Text>
                </View>

                <View style={[s.phoneRow, error ? s.inputErrorBorder : null]}>
                  <View style={s.countryPrefix}>
                    <Text style={s.flagText}>🇮🇳</Text>
                    <Text style={s.countryCode}>+91</Text>
                  </View>
                  <View style={s.phoneDivider} />
                  <TextInput
                    value={phone}
                    onChangeText={handlePhoneChange}
                    placeholder="Enter your mobile number"
                    placeholderTextColor="#9187A0"
                    keyboardType="number-pad"
                    maxLength={10}
                    returnKeyType="done"
                    onSubmitEditing={continuePhone}
                    style={s.phoneInput}
                  />
                </View>

                {error ? <Text style={s.errorText}>{error}</Text> : null}

                <Pressable
                  onPress={continuePhone}
                  style={({ pressed }) => [s.primaryBtn, pressed && s.primaryBtnPressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Mobile"
                >
                  <Text style={s.primaryBtnText}>Continue</Text>
                </Pressable>
              </View>
            ) : (
              <View style={[s.authCard, s.authCardStaff]}>
                <View style={s.staffHeaderRow}>
                  <Text style={s.staffCardTitle} numberOfLines={1} textBreakStrategy="simple">
                    Organiser Login
                  </Text>
                  <Pressable
                    onPress={() => {
                      setMode("phone");
                      setError(null);
                    }}
                    hitSlop={8}
                    style={s.backLinkBtn}
                  >
                    <Text style={s.backLink}>Traveller Login</Text>
                  </Pressable>
                </View>
                <Text style={s.staffCardSubtitle}>
                  Sign in with your assigned staff email and password. Organiser accounts are created
                  by an admin.
                </Text>

                <View style={s.staffFieldGroup}>
                  <Text style={s.fieldLabel}>Email Address</Text>
                  <TextInput
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      if (error) setError(null);
                    }}
                    placeholder="name@jainyatra.app"
                    placeholderTextColor="#9187A0"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    returnKeyType="next"
                    style={s.staffTextInput}
                  />
                </View>

                <View style={s.staffFieldGroup}>
                  <Text style={s.fieldLabel}>Password</Text>
                  <TextInput
                    value={password}
                    onChangeText={(v) => {
                      setPassword(v);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your password"
                    placeholderTextColor="#9187A0"
                    secureTextEntry
                    returnKeyType="done"
                    onSubmitEditing={() => void staffLogin()}
                    style={s.staffTextInput}
                  />
                </View>

                {error ? <Text style={s.errorText}>{error}</Text> : null}

                <Pressable
                  onPress={() => void staffLogin()}
                  disabled={busy}
                  style={({ pressed }) => [
                    s.staffPrimaryBtn,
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
                  style={({ pressed }) => [s.staffForgotBtn, pressed && s.secondaryBtnPressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Forgot or update password"
                >
                  <Text style={s.staffForgotBtnText}>Forgot / update password?</Text>
                </Pressable>
              </View>
            )}

            {/* ── SECONDARY STAFF ENTRY ──────────────────────────────────── */}
            {!isStaff ? (
              <Pressable
                onPress={() => {
                  setMode("staff");
                  setError(null);
                }}
                style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Organiser or Admin Login"
              >
                <UsersRound size={19} color="#582394" strokeWidth={1.9} />
                <Text style={s.secondaryBtnText}>Organiser Login</Text>
              </Pressable>
            ) : null}

            {/* ── LEGAL FOOTER ───────────────────────────────────────────── */}
            <View style={[s.footer, isStaff && s.footerStaff]}>
              <Text style={s.footerText}>
                By continuing, you agree to our{"\n"}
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
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.white,
  },
  waveWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 100,
  },
  safe: {
    flex: 1,
    backgroundColor: "transparent",
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    justifyContent: "space-between",
    gap: 18,
  },
  scrollContentStaff: {
    paddingTop: 10,
    paddingBottom: 12,
    justifyContent: "space-evenly",
    gap: 12,
  },

  // Hero branding
  hero: {
    alignItems: "center",
    paddingTop: 6,
  },
  heroStaff: {
    paddingTop: 2,
  },
  logoImg: {
    width: 162,
    height: 90,
  },
  logoImgStaff: {
    width: 122,
    height: 68,
  },
  brandName: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 30,
    lineHeight: 38,
    color: "#2D1252",
    marginTop: 2,
    textAlign: "center",
    paddingHorizontal: 4,
  },
  brandNameStaff: {
    fontSize: 25,
    lineHeight: 31,
    marginTop: 0,
  },
  tagline: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: "#5E566B",
    textAlign: "center",
  },
  taglineStaff: {
    fontSize: 12,
    lineHeight: 17,
  },
  supporting: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: "#5A5267",
    textAlign: "center",
    maxWidth: 305,
    marginTop: 12,
  },

  // Highlights row
  highlightsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  highlightDivider: {
    width: 1,
    height: 44,
    backgroundColor: "#E5DDF4",
    marginHorizontal: 4,
  },
  highlightDividerStaff: {
    height: 34,
  },
  highlightCard: {
    flex: 1,
    backgroundColor: "#F4EFFB",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 82,
  },
  highlightCardStaff: {
    borderRadius: 12,
    paddingVertical: 8,
    gap: 4,
    minHeight: 62,
  },
  highlightLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10,
    lineHeight: 13.5,
    color: "#2D1252",
    textAlign: "center",
  },
  highlightLabelStaff: {
    fontSize: 9.5,
    lineHeight: 12.5,
  },

  // Auth card
  authCard: {
    backgroundColor: colors.white,
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderWidth: 1,
    borderColor: "#EFEAF7",
    gap: 14,
    shadowColor: "#38245F",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  authCardStaff: {
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 10,
  },
  cardHeader: {
    gap: 3,
  },
  staffHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  backLinkBtn: {
    flexShrink: 0,
  },
  backLink: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.purple,
  },
  cardTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 28,
    color: "#2D1252",
  },
  staffCardTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: "#2D1252",
    flexShrink: 1,
  },
  cardSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    lineHeight: 18.5,
    color: "#6B6378",
  },
  staffCardSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: "#6B6378",
    marginTop: -2,
  },
  staffFieldGroup: {
    gap: 4,
  },
  fieldLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: "#2D1252",
  },
  phoneRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FCFAFF",
    borderWidth: 1,
    borderColor: "#E0D9EC",
    borderRadius: 14,
    overflow: "hidden",
  },
  inputErrorBorder: {
    borderColor: colors.danger,
  },
  countryPrefix: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 11,
    gap: 6,
  },
  flagText: {
    fontSize: 16,
    lineHeight: 20,
  },
  countryCode: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: "#2D1252",
  },
  phoneDivider: {
    width: 1,
    height: 26,
    backgroundColor: "#E3DCEB",
  },
  phoneInput: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  staffTextInput: {
    minHeight: 44,
    backgroundColor: "#FCFAFF",
    borderWidth: 1,
    borderColor: "#E0D9EC",
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 14,
    lineHeight: 19,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.danger,
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: "#531993",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  staffPrimaryBtn: {
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: "#531993",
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
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.white,
  },

  // Secondary staff button
  secondaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#F6F1FC",
    borderWidth: 1,
    borderColor: "#DFCEF7",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingHorizontal: 16,
  },
  staffForgotBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: "#F6F1FC",
    borderWidth: 1,
    borderColor: "#DFCEF7",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  staffForgotBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    lineHeight: 19,
    color: "#2D1252",
  },
  secondaryBtnPressed: {
    opacity: 0.86,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    lineHeight: 20,
    color: "#2D1252",
  },

  // Footer
  footer: {
    paddingTop: 2,
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  footerStaff: {
    paddingTop: 0,
    paddingBottom: 2,
  },
  footerText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: "#766D84",
    textAlign: "center",
  },
  footerLink: {
    fontFamily: homeTheme.fonts.semibold,
    color: colors.purple,
  },
});
