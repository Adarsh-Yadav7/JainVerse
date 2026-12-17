import {
  getSeedLegalDocument,
  TRAVELLER_POLICY_LIST_KEYS,
  type LegalDocumentKey,
} from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Headphones, ShieldCheck } from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { LegalDocumentRow, openLegalDocumentScreen } from "@/src/features/legal/LegalComponents";
import { setMarketingConsent } from "@/src/features/legal/legalService";
import { homeTheme } from "@/src/theme";

export default function TravellerLegalPoliciesScreen() {
  const { legalStatus, refreshLegalConsent, unreadNotificationsCount, refreshUnreadNotifications } =
    useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [refreshing, setRefreshing] = useState(false);
  const [marketingBusy, setMarketingBusy] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      await Promise.all([refreshLegalConsent(), refreshUnreadNotifications()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshLegalConsent, refreshUnreadNotifications]);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  async function toggleMarketing(nextValue: boolean) {
    if (marketingBusy) return;
    setMarketingBusy(true);
    try {
      await setMarketingConsent(nextValue, "traveller_legal_policies");
      await refreshLegalConsent();
    } finally {
      setMarketingBusy(false);
    }
  }

  const docs = TRAVELLER_POLICY_LIST_KEYS.map((key) => {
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
      return { text: "Accepted per booking before payment", tone: "neutral" as const };
    }
    if (key === "cancellation_refund_policy") {
      return acceptedVersion
        ? { text: `Accepted v${acceptedVersion}`, tone: "success" as const }
        : { text: "Reviewed per Yatra before payment", tone: "neutral" as const };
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
          style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
        >
          <Text style={s.title}>Legal & Policies</Text>
          <Text style={s.subtitle}>
            Review JainVerse terms, privacy commitments, traveller guidelines, and Yatra policies.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.infoBanner}>
            <ShieldCheck size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.infoText}>
              You can read the Food & Dietary Policy here anytime. Formal Food & Dietary Policy
              acceptance is collected only on the Review Before Booking step for each specific Yatra.
            </Text>
          </View>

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

          <View style={s.card}>
            <View style={s.prefRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.prefTitle}>Optional Yatra Announcements</Text>
                <Text style={s.prefSub}>
                  Receive optional updates about new pilgrimages and community announcements.
                </Text>
              </View>
              <Switch
                value={Boolean(legalStatus?.marketing_consent?.consent_status)}
                onValueChange={(v) => void toggleMarketing(v)}
                disabled={marketingBusy}
                trackColor={{
                  false: homeTheme.colors.BORDER,
                  true: homeTheme.colors.PRIMARY_PURPLE,
                }}
                thumbColor={homeTheme.colors.WHITE}
              />
            </View>
          </View>

          <Pressable
            onPress={() => router.push("/user/support")}
            style={({ pressed }) => [s.supportBtn, pressed && { opacity: 0.88 }]}
          >
            <Headphones size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.supportBtnText}>Questions or privacy requests? Contact Support</Text>
          </Pressable>
        </View>
      </Animated.ScrollView>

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
  content: { flexGrow: 1 },
  heroHeader: {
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
  listCol: {
    gap: 10,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  prefTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  prefSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  supportBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  supportBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
