import type { LegalDocumentKey, LegalDocumentRecord } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ArrowLeft, CheckCircle2, FileText, Headphones } from "lucide-react-native";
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
import { fetchLegalDocumentByKey } from "@/src/features/legal/legalService";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type PublicSupportSettings = {
  support_email?: string | null;
  support_phone?: string | null;
  support_whatsapp?: string | null;
};

export default function LegalDocumentDetailScreen() {
  const { key: rawKey } = useLocalSearchParams<{ key: string | string[] }>();
  const docKey = (Array.isArray(rawKey) ? rawKey[0] : rawKey) as LegalDocumentKey | undefined;
  const { session, profile, legalStatus } = useSession();
  const insets = useSafeAreaInsets();

  const [doc, setDoc] = useState<LegalDocumentRecord | null>(null);
  const [support, setSupport] = useState<PublicSupportSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        if (!docKey) throw new Error("Missing document identifier.");
        const [fetched, settings] = await Promise.all([
          fetchLegalDocumentByKey(docKey, Boolean(session)),
          rpc<PublicSupportSettings>("get_public_settings").catch(() => null),
        ]);
        if (!active) return;
        if (!fetched) {
          throw new Error("This legal document is not available for your account.");
        }
        setDoc(fetched);
        setSupport(settings);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load legal document.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [docKey, session]);

  const statusEntry = legalStatus?.documents.find((d) => d.document_key === docKey);
  const paragraphs = (doc?.content ?? "")
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <View style={s.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          hitSlop={10}
          style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={19} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
        </Pressable>
        <JainVerseMark size={22} />
        <View style={{ flex: 1 }} />
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={s.centerCard}>
            <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.centerText}>Loading document…</Text>
          </View>
        ) : error || !doc ? (
          <View style={s.centerCard}>
            <AlertCircle size={22} strokeWidth={2} color="#B42318" />
            <Text style={s.errorTitle}>Document unavailable</Text>
            <Text style={s.centerText}>{error ?? "Could not load document."}</Text>
          </View>
        ) : (
          <>
            <LinearGradient
              colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={s.hero}
            >
              <View style={s.iconPill}>
                <FileText size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.iconPillText}>Legal Document · v{doc.version}</Text>
              </View>
              <Text style={s.title}>{doc.title}</Text>
              <Text style={s.subtitle}>{doc.description}</Text>

              <View style={s.metaRow}>
                <View style={s.metaChip}>
                  <Text style={s.metaChipText}>
                    Applies to:{" "}
                    {doc.applicable_roles
                      .map((r) => (r === "traveller" ? "Travellers" : "Organisers"))
                      .join(" & ")}
                  </Text>
                </View>
                {statusEntry?.accepted_version ? (
                  <View style={[s.metaChip, s.metaChipSuccess]}>
                    <CheckCircle2 size={12} strokeWidth={2.2} color={homeTheme.colors.SUCCESS} />
                    <Text style={s.metaChipSuccessText}>
                      Accepted v{statusEntry.accepted_version}
                    </Text>
                  </View>
                ) : null}
              </View>
            </LinearGradient>

            <View style={s.body}>
              <View style={s.docCard}>
                {paragraphs.map((block, index) => {
                  const firstLine = block.split("\n")[0] ?? "";
                  const isHeading = /^\d+\.\s/.test(firstLine);
                  if (isHeading) {
                    const rest = block.split("\n").slice(1).join("\n").trim();
                    return (
                      <View key={index} style={s.sectionBlock}>
                        <Text style={s.sectionHeading}>{firstLine}</Text>
                        {rest ? <Text style={s.bodyText}>{rest}</Text> : null}
                      </View>
                    );
                  }
                  return (
                    <Text key={index} style={s.bodyText}>
                      {block}
                    </Text>
                  );
                })}
              </View>

              {(support?.support_email?.trim() ||
                support?.support_phone?.trim() ||
                support?.support_whatsapp?.trim() ||
                profile?.role === "traveller") ? (
                <View style={s.supportCard}>
                  <View style={s.supportHead}>
                    <Headphones size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.supportTitle}>Grievance & Support Contact</Text>
                  </View>
                  {support?.support_email?.trim() ? (
                    <Text style={s.supportLine}>Email: {support.support_email.trim()}</Text>
                  ) : null}
                  {support?.support_phone?.trim() ? (
                    <Text style={s.supportLine}>Phone: {support.support_phone.trim()}</Text>
                  ) : null}
                  {support?.support_whatsapp?.trim() ? (
                    <Text style={s.supportLine}>WhatsApp: {support.support_whatsapp.trim()}</Text>
                  ) : null}
                  {profile?.role === "traveller" ? (
                    <Pressable
                      onPress={() => router.push("/user/support")}
                      style={({ pressed }) => [s.supportBtn, pressed && { opacity: 0.88 }]}
                    >
                      <Text style={s.supportBtnText}>Open Contact Support</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: homeTheme.colors.WHITE },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 8,
  },
  iconPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  iconPillText: {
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
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  metaChipText: {
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metaChipSuccess: {
    backgroundColor: "#ECFDF3",
    borderColor: "#BBF7D0",
  },
  metaChipSuccessText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 11.5,
    color: homeTheme.colors.SUCCESS,
  },
  body: {
    paddingHorizontal: 20,
    gap: 14,
  },
  docCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 18,
    gap: 14,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionHeading: {
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    fontSize: 15,
    lineHeight: 21,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  bodyText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 21,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  supportCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 8,
  },
  supportHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  supportTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 14.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  supportLine: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  supportBtn: {
    marginTop: 4,
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  supportBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  centerCard: {
    margin: 20,
    padding: 24,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 8,
  },
  errorTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 15,
    color: "#B42318",
  },
  centerText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
});
