import {
  getSeedLegalDocument,
  ORGANISER_POLICY_LIST_KEYS,
  type LegalDocumentKey,
} from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { ShieldCheck } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Animated, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { LegalDocumentRow, openLegalDocumentScreen } from "@/src/features/legal/LegalComponents";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { homeTheme } from "@/src/theme";

export default function OrganiserLegalPoliciesScreen() {
  const { legalStatus, refreshLegalConsent } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      await refreshLegalConsent();
    } finally {
      setRefreshing(false);
    }
  }, [refreshLegalConsent]);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  const docs = ORGANISER_POLICY_LIST_KEYS.map((key) => {
    const live = legalStatus?.documents.find((d) => d.document_key === key);
    if (live) return live;
    const fallback = getSeedLegalDocument(key);
    return {
      ...fallback,
      id: key,
      published_at: "",
      accepted_version: null,
      accepted_at: null,
      needs_acceptance: false,
    };
  });

  function badgeFor(key: LegalDocumentKey, acceptedVersion?: string | null, needsAcceptance?: boolean) {
    if (key === "food_dietary_policy") {
      return { text: "Accepted per Yatra when creating or editing", tone: "neutral" as const };
    }
    if (key === "cancellation_refund_policy") {
      return acceptedVersion
        ? { text: `Accepted v${acceptedVersion}`, tone: "success" as const }
        : { text: "Disclosed per Yatra listing", tone: "neutral" as const };
    }
    if (needsAcceptance) {
      return { text: "Acceptance required", tone: "warning" as const };
    }
    if (acceptedVersion) {
      return { text: `Accepted v${acceptedVersion}`, tone: "success" as const };
    }
    return { text: "Active policy", tone: "neutral" as const };
  }

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[s.hero, { paddingTop: navbarHeight + 10 }]}
        >
          <Text style={s.title}>Legal & Policies</Text>
          <Text style={s.subtitle}>
            Review organiser agreements, privacy commitments, dietary rules, and content guidelines.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.infoBanner}>
            <ShieldCheck size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.infoText}>
              You can read the Food & Dietary Policy here anytime. Mandatory acceptance is collected
              per Yatra during Yatra creation and material edits.
            </Text>
          </View>

          {legalStatus?.onboarding_required ? (
            <Pressable
              onPress={() => router.push("/organiser/legal-consent")}
              style={({ pressed }) => [s.actionBanner, pressed && { opacity: 0.9 }]}
            >
              <Text style={s.actionBannerTitle}>Complete Organiser Terms & Responsibilities</Text>
              <Text style={s.actionBannerSub}>
                Accept mandatory organiser agreements to unlock Yatra publishing.
              </Text>
            </Pressable>
          ) : null}

          <View style={s.listCol}>
            {docs.map((doc) => {
              const badge = badgeFor(
                doc.document_key,
                doc.accepted_version,
                doc.needs_acceptance,
              );
              return (
                <LegalDocumentRow
                  key={doc.document_key}
                  doc={doc}
                  badgeText={badge.text}
                  badgeTone={badge.tone}
                  onPress={() => openLegalDocumentScreen(doc.document_key)}
                />
              );
            })}
          </View>
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar backdropOpacity={backdropOpacity} showBack />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  content: { flexGrow: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 3,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 22,
    lineHeight: 27,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 20,
    gap: 12,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DFD3F7",
    padding: 12,
  },
  infoText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  actionBanner: {
    backgroundColor: "#FEF7E6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F5D999",
    padding: 13,
    gap: 3,
  },
  actionBannerTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 13.5,
    color: "#92400E",
  },
  actionBannerSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: "#92400E",
  },
  listCol: {
    gap: 10,
  },
});
