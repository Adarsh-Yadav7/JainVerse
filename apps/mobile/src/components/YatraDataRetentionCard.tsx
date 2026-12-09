import {
  canExportYatraData,
  computeDeletionDeadline,
  formatIstSchedule,
  formatRemainingRetentionTime,
} from "@jain-yatra/shared";
import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock,
  Download,
  Share2,
  ShieldCheck,
  Trash2,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

type ExportResponse = {
  signedUrl: string;
  fileName: string;
  expiresInSeconds: number;
  exportedAt: string;
  deletionDeadline: string | null;
  summary: {
    participants: number;
    verifiedPayments: number;
    totalPayments: number;
    totalPaymentAmount: number;
    messages: number;
  };
};

type Props = {
  yatra: {
    id: string;
    name: string;
    status: string;
    completed_at: string | null;
    data_deletion_at: string | null;
    temp_data_deleted_at: string | null;
  };
};

export function YatraDataRetentionCard({ yatra }: Props) {
  const [now, setNow] = useState(() => new Date());
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  if (yatra.status !== "completed") {
    return null;
  }

  const effectiveDeadline =
    yatra.data_deletion_at ??
    (yatra.completed_at ? computeDeletionDeadline(yatra.completed_at).toISOString() : null);

  const schedule = effectiveDeadline ? formatIstSchedule(effectiveDeadline) : null;
  const remaining = formatRemainingRetentionTime(effectiveDeadline, now);
  const eligibility = canExportYatraData({
    status: yatra.status,
    completedAt: yatra.completed_at,
    dataDeletionAt: effectiveDeadline,
    tempDataDeletedAt: yatra.temp_data_deleted_at,
    now,
  });

  function promptExportConfirmation() {
    if (!eligibility.allowed || exporting) return;
    Alert.alert(
      "Export Yatra Data (Confidential)",
      "This PDF includes personal traveller information (names, phone numbers, DOB/age, payment proof screenshots, and group chat history). Please store the downloaded file securely and never share it publicly.\n\nNote: Exporting does not delay or cancel the scheduled 72-hour data deletion.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Generate PDF", onPress: () => void runExport() },
      ],
    );
  }

  async function runExport() {
    setExporting(true);
    setError(null);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke<ExportResponse>(
        "export-yatra-data",
        { body: { yatraId: yatra.id } },
      );

      if (fnErr) {
        if (fnErr instanceof FunctionsHttpError) {
          const status = fnErr.context?.status;
          let msg = fnErr.message;
          try {
            const payload = (await fnErr.context.json()) as { error?: string; message?: string };
            msg = payload?.error || payload?.message || msg;
          } catch {
            // Keep default HTTP message
          }
          if (status === 404) {
            throw new Error(
              "The export-yatra-data Edge Function is not deployed yet on Supabase. Deploy it with: npx supabase functions deploy export-yatra-data",
            );
          }
          throw new Error(msg);
        }
        throw new Error(fnErr.message);
      }

      if (!data?.signedUrl) {
        throw new Error("Export completed without a downloadable PDF URL.");
      }

      setExportResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate Yatra PDF export.");
    } finally {
      setExporting(false);
    }
  }

  async function openDownload() {
    if (!exportResult?.signedUrl) return;
    try {
      await Linking.openURL(exportResult.signedUrl);
    } catch {
      setError("Could not open the PDF link on this device. Tap Share PDF or retry export.");
    }
  }

  async function sharePdf() {
    if (!exportResult?.signedUrl) return;
    try {
      await Share.share({
        title: exportResult.fileName,
        url: exportResult.signedUrl,
        message: `${yatra.name} – Yatra Data Export (signed private link valid for 5 minutes): ${exportResult.signedUrl}`,
      });
    } catch {
      // Ignore user cancellation
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <View style={styles.titleIcon}>
            <Archive size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
          </View>
          <Text style={styles.sectionTitle}>Yatra Data & Export</Text>
        </View>
        <View style={[styles.badge, !eligibility.allowed && styles.badgeExpired]}>
          <Text style={[styles.badgeText, !eligibility.allowed && styles.badgeTextExpired]}>
            {eligibility.allowed ? "Export open" : "Expired"}
          </Text>
        </View>
      </View>

      <View style={styles.scheduleBox}>
        <View style={styles.scheduleRow}>
          <Clock size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
          <Text style={styles.scheduleLine}>
            <Text style={styles.scheduleLabel}>Deletion scheduled: </Text>
            {schedule ? schedule.fullLabel : "Calculating..."}
          </Text>
        </View>
        <Text style={[styles.remainingLine, !eligibility.allowed && styles.remainingExpired]}>
          Time remaining: {yatra.temp_data_deleted_at ? "Deleted as scheduled" : remaining.label}
        </Text>
      </View>

      <View style={styles.splitInfo}>
        <View style={styles.infoBlock}>
          <View style={styles.infoHeaderRow}>
            <Trash2 size={13} color="#B4233C" strokeWidth={2.2} />
            <Text style={styles.infoHeadingDelete}>Deleted after 72 hours</Text>
          </View>
          <Text style={styles.infoBody}>
            • Payment proof screenshots{"\n"}
            • Group chat messages{"\n"}
            • Chat images & temporary attachments{"\n"}
            • Temporary export storage files
          </Text>
        </View>
        <View style={styles.infoBlock}>
          <View style={styles.infoHeaderRow}>
            <ShieldCheck size={13} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
            <Text style={styles.infoHeadingKeep}>Retained permanently</Text>
          </View>
          <Text style={styles.infoBody}>
            • Yatra info & confirmed booking records{"\n"}
            • Payment amounts, status & receipts{"\n"}
            • Organiser profile, reviews & ratings{"\n"}
            • Published post-Yatra photo galleries
          </Text>
        </View>
      </View>

      {eligibility.allowed ? (
        <Pressable
          onPress={promptExportConfirmation}
          disabled={exporting}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && { opacity: 0.9 },
            exporting && { opacity: 0.65 },
          ]}
        >
          <Download size={16} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
          <Text style={styles.primaryBtnText}>
            {exporting ? "Preparing Yatra PDF..." : "Export Yatra Data"}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.expiredBox}>
          <Text style={styles.expiredText}>{eligibility.reason}</Text>
        </View>
      )}

      {exporting ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
          <Text style={styles.loadingText}>
            Compiling participants, payment proofs, and chat archive into PDF...
          </Text>
        </View>
      ) : null}

      {exportResult ? (
        <View style={styles.successBox}>
          <View style={styles.infoHeaderRow}>
            <CheckCircle2 size={15} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
            <Text style={styles.successTitle}>PDF export ready</Text>
          </View>
          <Text style={styles.successMeta}>
            {exportResult.summary.participants} participants · {exportResult.summary.verifiedPayments}/
            {exportResult.summary.totalPayments} verified payments (₹
            {Number(exportResult.summary.totalPaymentAmount).toLocaleString("en-IN")}) ·{" "}
            {exportResult.summary.messages} group messages
          </Text>
          <Text style={styles.privacyNote}>
            Contains personal traveller data. Private download link expires in 5 minutes and does not
            delay deletion.
          </Text>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => void openDownload()}
              style={({ pressed }) => [styles.smallPrimaryBtn, pressed && { opacity: 0.9 }]}
            >
              <Download size={14} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
              <Text style={styles.smallPrimaryBtnText}>Download PDF</Text>
            </Pressable>
            <Pressable
              onPress={() => void sharePdf()}
              style={({ pressed }) => [styles.smallSecondaryBtn, pressed && { opacity: 0.85 }]}
            >
              <Share2 size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <Text style={styles.smallSecondaryBtnText}>Share PDF</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBox}>
          <AlertCircle size={15} color="#B4233C" strokeWidth={2} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.errorText}>{error}</Text>
            {eligibility.allowed && !exporting ? (
              <Pressable onPress={() => void runExport()} hitSlop={8}>
                <Text style={styles.retryText}>Retry export</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  titleIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  badge: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeExpired: {
    backgroundColor: "#FFF1F3",
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  badgeTextExpired: {
    color: "#B4233C",
  },
  scheduleBox: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 4,
  },
  scheduleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  scheduleLabel: {
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  scheduleLine: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  remainingLine: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
    paddingLeft: 20,
  },
  remainingExpired: {
    color: "#B4233C",
  },
  splitInfo: {
    gap: 8,
  },
  infoBlock: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 4,
  },
  infoHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoHeadingDelete: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: "#B4233C",
  },
  infoHeadingKeep: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.SUCCESS,
  },
  infoBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  expiredBox: {
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  expiredText: {
    fontFamily: homeTheme.fonts.medium,
    color: "#B4233C",
    fontSize: 12,
    lineHeight: 17,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  successBox: {
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BDECD1",
    gap: 7,
  },
  successTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    color: homeTheme.colors.SUCCESS,
  },
  successMeta: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  privacyNote: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
    lineHeight: 15.5,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  smallPrimaryBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  smallPrimaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
  },
  smallSecondaryBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  smallSecondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  errorText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B4233C",
  },
  retryText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
