import { ORGANISER_ONBOARDING_DOC_KEYS } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AlertCircle, LogOut, ShieldCheck, UserRound } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  InlineDocLink,
  LegalCheckboxRow,
  openLegalDocumentScreen,
} from "@/src/features/legal/LegalComponents";
import { acceptOnboardingLegalDocuments } from "@/src/features/legal/legalService";
import { homeTheme } from "@/src/theme";

export default function OrganiserLegalConsentScreen() {
  const { profile, legalStatus, refreshLegalConsent, signOut } = useSession();
  const insets = useSafeAreaInsets();

  const [agreeTermsAndOrganiser, setAgreeTermsAndOrganiser] = useState(false);
  const [readPrivacy, setReadPrivacy] = useState(false);
  const [agreeCommunity, setAgreeCommunity] = useState(false);
  const [agreePhotoPolicy, setAgreePhotoPolicy] = useState(false);
  const [confirmAccuracy, setConfirmAccuracy] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (legalStatus && !legalStatus.onboarding_required && profile?.role === "organiser") {
      router.replace("/organiser/home");
    }
  }, [legalStatus, profile?.role]);

  const allChecked =
    agreeTermsAndOrganiser &&
    readPrivacy &&
    agreeCommunity &&
    agreePhotoPolicy &&
    confirmAccuracy;

  const missingKeys = legalStatus?.missing_document_keys ?? [];

  async function submit() {
    if (!allChecked) {
      setError("Please select all required agreements and confirm your account information is accurate.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await acceptOnboardingLegalDocuments({
        documentKeys: [...ORGANISER_ONBOARDING_DOC_KEYS],
        accuracyConfirmed: true,
      });
      await refreshLegalConsent();
      router.replace("/organiser/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record organiser acceptance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={s.hero}
        >
          <JainVerseMark size={26} />
          <View style={s.badge}>
            <ShieldCheck size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.badgeText}>Organiser Onboarding</Text>
          </View>
          <Text style={s.title}>Organiser Terms & Responsibilities</Text>
          <Text style={s.subtitle}>
            Welcome to JainVerse. Before publishing Yatras or uploading media, please review and
            accept your organiser responsibilities. Food & Dietary compliance is confirmed per Yatra
            when creating or editing listings.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.card}>
            <Text style={s.cardHeading}>Documents to review</Text>
            <Text style={s.cardSub}>Tap any agreement below to open and read the full text.</Text>
            <View style={s.pillWrap}>
              {(
                [
                  { key: "terms_conditions", label: "Terms & Conditions" },
                  { key: "organiser_agreement", label: "Organiser Agreement" },
                  { key: "privacy_policy", label: "Privacy Policy" },
                  { key: "community_guidelines", label: "Community Guidelines" },
                  { key: "photo_content_policy", label: "Photo & Content Policy" },
                ] as const
              ).map((item) => {
                const updated = missingKeys.includes(item.key);
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => openLegalDocumentScreen(item.key)}
                    style={({ pressed }) => [
                      s.docLinkChip,
                      updated && s.docLinkChipHighlight,
                      pressed && { opacity: 0.85 },
                    ]}
                    accessibilityRole="link"
                    accessibilityLabel={`Read ${item.label}`}
                  >
                    <Text style={s.docLinkChipText}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={s.card}>
            <Text style={s.cardHeading}>Mandatory organiser agreements</Text>

            <LegalCheckboxRow
              checked={agreeTermsAndOrganiser}
              onToggle={() => {
                setAgreeTermsAndOrganiser((v) => !v);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I agree to the Terms and Conditions and Organiser Agreement"
            >
              <Text style={s.checkText}>
                I agree to the{" "}
                <InlineDocLink label="Terms & Conditions" documentKey="terms_conditions" /> and{" "}
                <InlineDocLink label="Organiser Agreement" documentKey="organiser_agreement" />.
              </Text>
            </LegalCheckboxRow>

            <LegalCheckboxRow
              checked={readPrivacy}
              onToggle={() => {
                setReadPrivacy((v) => !v);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I have read the Privacy Policy"
            >
              <Text style={s.checkText}>
                I have read the <InlineDocLink label="Privacy Policy" documentKey="privacy_policy" />.
              </Text>
            </LegalCheckboxRow>

            <LegalCheckboxRow
              checked={agreeCommunity}
              onToggle={() => {
                setAgreeCommunity((v) => !v);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I agree to follow the Community Guidelines"
            >
              <Text style={s.checkText}>
                I agree to follow the{" "}
                <InlineDocLink label="Community Guidelines" documentKey="community_guidelines" />.
              </Text>
            </LegalCheckboxRow>

            <LegalCheckboxRow
              checked={agreePhotoPolicy}
              onToggle={() => {
                setAgreePhotoPolicy((v) => !v);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I agree to the Photo and Content Policy"
            >
              <Text style={s.checkText}>
                I agree to the{" "}
                <InlineDocLink label="Photo & Content Policy" documentKey="photo_content_policy" />.
              </Text>
            </LegalCheckboxRow>
          </View>

          <View style={s.card}>
            <Text style={s.cardHeading}>Account accuracy confirmation</Text>
            <LegalCheckboxRow
              checked={confirmAccuracy}
              onToggle={() => {
                setConfirmAccuracy((v) => !v);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I confirm that my organiser information is genuine and accurate"
            >
              <Text style={s.checkText}>
                I confirm that my organiser information is genuine and accurate.
              </Text>
            </LegalCheckboxRow>
          </View>

          {error ? (
            <View style={s.errorBox}>
              <AlertCircle size={16} strokeWidth={2} color="#B42318" />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy || !allChecked}
            style={({ pressed }) => [
              s.primaryBtn,
              (!allChecked || busy) && s.primaryBtnDisabled,
              pressed && allChecked && !busy && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Accept and Continue"
          >
            {busy ? (
              <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
            ) : (
              <Text style={s.primaryBtnText}>Accept & Continue</Text>
            )}
          </Pressable>

          <View style={s.footerLinks}>
            <Pressable
              onPress={() => router.push("/organiser/profile")}
              style={({ pressed }) => [s.footerBtn, pressed && { opacity: 0.75 }]}
            >
              <UserRound size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.footerBtnText}>View Organiser Profile</Text>
            </Pressable>

            <Pressable
              onPress={() => void signOut().then(() => router.replace("/login"))}
              style={({ pressed }) => [s.footerBtn, pressed && { opacity: 0.75 }]}
            >
              <LogOut size={14} strokeWidth={2} color="#B42318" />
              <Text style={[s.footerBtnText, { color: "#B42318" }]}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F2FC" },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  content: { flexGrow: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
    gap: 8,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 4,
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 22,
    lineHeight: 28,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 20,
    gap: 14,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 10,
  },
  cardHeading: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 15,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  cardSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  docLinkChip: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#DFD3F7",
  },
  docLinkChipHighlight: {
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  docLinkChipText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  checkText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    fontSize: 12.5,
    color: "#B42318",
  },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnDisabled: {
    opacity: 0.5,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 14.5,
    color: homeTheme.colors.WHITE,
  },
  footerLinks: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  footerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
  },
  footerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
