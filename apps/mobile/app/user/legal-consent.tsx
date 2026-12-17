import { TRAVELLER_ONBOARDING_DOC_KEYS } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AlertCircle, Headphones, LogOut, ShieldCheck } from "lucide-react-native";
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

export default function TravellerLegalConsentScreen() {
  const { profile, legalStatus, refreshLegalConsent, signOut } = useSession();
  const insets = useSafeAreaInsets();

  const [agreeTermsAndTraveller, setAgreeTermsAndTraveller] = useState(false);
  const [readPrivacy, setReadPrivacy] = useState(false);
  const [agreeCommunity, setAgreeCommunity] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (legalStatus && !legalStatus.onboarding_required && profile?.role === "traveller") {
      router.replace(profile.profileComplete ? "/user/home" : "/complete-profile");
    }
  }, [legalStatus, profile?.role, profile?.profileComplete]);

  const allRequiredChecked = agreeTermsAndTraveller && readPrivacy && agreeCommunity;
  const missingKeys = legalStatus?.missing_document_keys ?? [];
  const isReacceptance =
    Boolean(legalStatus?.onboarding_required) &&
    (legalStatus?.documents.some((d) => Boolean(d.accepted_version)) ?? false);

  async function submit() {
    if (!allRequiredChecked) {
      setError("Please review and select all three required agreements to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await acceptOnboardingLegalDocuments({
        documentKeys: [...TRAVELLER_ONBOARDING_DOC_KEYS],
        marketingConsent: marketingOptIn,
      });
      await refreshLegalConsent();
      router.replace(profile?.profileComplete ? "/user/home" : "/complete-profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your acceptance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={[
          s.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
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
            <Text style={s.badgeText}>
              {isReacceptance ? "Updated Agreements" : "Traveller Onboarding"}
            </Text>
          </View>
          <Text style={s.title}>A Few Things Before You Begin</Text>
          <Text style={s.subtitle}>
            {isReacceptance
              ? "Our legal agreements have been updated. Please review and accept the updated documents to continue using JainVerse."
              : "Please review and accept the agreements below before completing your JainVerse traveller registration."}
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.docLinksCard}>
            <Text style={s.cardHeading}>Documents to review</Text>
            <Text style={s.cardSub}>
              Tap any document title below to read the complete terms before confirming.
            </Text>
            <View style={s.pillWrap}>
              {(
                [
                  { key: "terms_conditions", label: "Terms & Conditions" },
                  { key: "traveller_agreement", label: "Traveller Agreement" },
                  { key: "privacy_policy", label: "Privacy Policy" },
                  { key: "community_guidelines", label: "Community Guidelines" },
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

          <View style={s.checksCard}>
            <Text style={s.cardHeading}>Required confirmations</Text>

            <LegalCheckboxRow
              checked={agreeTermsAndTraveller}
              onToggle={() => {
                setAgreeTermsAndTraveller((prev) => !prev);
                if (error) setError(null);
              }}
              disabled={busy}
              accessibilityLabel="I agree to the Terms and Conditions and Traveller Agreement"
            >
              <Text style={s.checkText}>
                I agree to the <InlineDocLink label="Terms & Conditions" documentKey="terms_conditions" />{" "}
                and <InlineDocLink label="Traveller Agreement" documentKey="traveller_agreement" />.
              </Text>
            </LegalCheckboxRow>

            <LegalCheckboxRow
              checked={readPrivacy}
              onToggle={() => {
                setReadPrivacy((prev) => !prev);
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
                setAgreeCommunity((prev) => !prev);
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
          </View>

          <View style={s.optionalCard}>
            <Text style={s.optionalHeading}>Optional communications</Text>
            <LegalCheckboxRow
              checked={marketingOptIn}
              onToggle={() => setMarketingOptIn((prev) => !prev)}
              disabled={busy}
              accessibilityLabel="Optional: receive Yatra announcements and community updates"
            >
              <Text style={s.optionalText}>
                I would like to receive optional updates about new Yatras and community
                announcements. (Optional)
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
            disabled={busy || !allRequiredChecked}
            style={({ pressed }) => [
              s.primaryBtn,
              (!allRequiredChecked || busy) && s.primaryBtnDisabled,
              pressed && allRequiredChecked && !busy && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Agree and Continue"
          >
            {busy ? (
              <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
            ) : (
              <Text style={s.primaryBtnText}>Agree & Continue</Text>
            )}
          </Pressable>

          <View style={s.footerLinks}>
            <Pressable
              onPress={() => router.push("/user/support")}
              style={({ pressed }) => [s.footerBtn, pressed && { opacity: 0.75 }]}
            >
              <Headphones size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.footerBtnText}>Contact Support</Text>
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
    fontSize: 23,
    lineHeight: 29,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 19.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 20,
    gap: 14,
  },
  docLinksCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 8,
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
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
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
  checksCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 10,
  },
  checkText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  optionalCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 8,
  },
  optionalHeading: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 13,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  optionalText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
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
