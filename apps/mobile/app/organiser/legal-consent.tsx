import { ORGANISER_ONBOARDING_DOC_KEYS } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AlertCircle, LogOut, ShieldCheck, UserRound } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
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
      <View
        style={[
          s.screen,
          { paddingBottom: Math.max(insets.bottom, 10) + 10 },
        ]}
      >
        <View style={s.topGroup}>
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={s.hero}
        >
          <View style={s.heroTopRow}>
            <JainVerseMark size={20} />
            <View style={s.badge}>
              <ShieldCheck size={11} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.badgeText}>Organiser Onboarding</Text>
            </View>
          </View>
          <Text style={s.title}>Organiser Terms & Responsibilities</Text>
          <Text style={s.subtitle} numberOfLines={2}>
            Review and accept your organiser responsibilities before publishing Trips. Food & Dietary compliance is confirmed per Trip.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.card}>
            <Text style={s.cardHeading}>Documents to review</Text>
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
              <AlertCircle size={14} strokeWidth={2} color="#B42318" />
              <Text style={s.errorText} numberOfLines={2}>{error}</Text>
            </View>
          ) : null}
        </View>
        </View>

        <View style={s.bottomGroup}>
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
              <UserRound size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.footerBtnText}>View Organiser Profile</Text>
            </Pressable>

            <Pressable
              onPress={() => void signOut().then(() => router.replace("/login"))}
              style={({ pressed }) => [s.footerBtn, pressed && { opacity: 0.75 }]}
            >
              <LogOut size={13} strokeWidth={2} color="#B42318" />
              <Text style={[s.footerBtnText, { color: "#B42318" }]}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F2FC" },
  screen: {
    flex: 1,
    justifyContent: "space-between",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  topGroup: {
    flex: 1,
    justifyContent: "space-between",
  },
  hero: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 6,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 19,
    lineHeight: 24,
    color: homeTheme.colors.DEEP_PURPLE,
    marginTop: 4,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    flex: 1,
    justifyContent: "space-evenly",
    paddingHorizontal: 18,
    paddingTop: 1,
    paddingBottom: 10,
    gap: 10,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 12,
    gap: 8,
  },
  cardHeading: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  docLinkChip: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "#DFD3F7",
  },
  docLinkChipHighlight: {
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  docLinkChipText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  checkText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: "#B42318",
  },
  bottomGroup: {
    paddingHorizontal: 18,
    paddingTop: 14,
    gap: 8,
  },
  primaryBtn: {
    height: 46,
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
    fontSize: 14,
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
    gap: 5,
    paddingVertical: 5,
  },
  footerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
