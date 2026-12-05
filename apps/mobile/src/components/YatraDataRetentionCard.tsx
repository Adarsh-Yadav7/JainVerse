import {
  canExportYatraData,
  computeDeletionDeadline,
  formatIstSchedule,
  formatRemainingRetentionTime,
} from "@jain-yatra/shared";
import { FunctionsHttpError } from "@supabase/supabase-js";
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
import { Button, Card, ErrorText, Muted, Pill } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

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
    <Card>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Yatra Data & Export</Text>
        <Pill label={eligibility.allowed ? "Export open" : "Expired"} />
      </View>

      <View style={styles.scheduleBox}>
        <Text style={styles.scheduleLine}>
          <Text style={styles.scheduleLabel}>Data deletion scheduled: </Text>
          {schedule ? schedule.fullLabel : "Calculating..."}
        </Text>
        <Text style={[styles.remainingLine, !eligibility.allowed && styles.remainingExpired]}>
          <Text style={styles.scheduleLabel}>Time remaining: </Text>
          {yatra.temp_data_deleted_at ? "Deleted as scheduled" : remaining.label}
        </Text>
      </View>

      <View style={styles.splitInfo}>
        <View style={styles.infoBlock}>
          <Text style={styles.infoHeadingDelete}>Deleted after 72 hours</Text>
          <Muted>
            • Payment proof screenshots{"\n"}
            • Group chat messages{"\n"}
            • Chat images & temporary attachments{"\n"}
            • Temporary export storage files
          </Muted>
        </View>
        <View style={styles.infoBlock}>
          <Text style={styles.infoHeadingKeep}>Retained permanently</Text>
          <Muted>
            • Yatra info & confirmed booking records{"\n"}
            • Payment amounts, status & receipts{"\n"}
            • Organiser profile, reviews & ratings{"\n"}
            • Published post-Yatra photo galleries
          </Muted>
        </View>
      </View>

      {eligibility.allowed ? (
        <Button
          label={exporting ? "Preparing Yatra PDF…" : "Export Yatra Data"}
          busy={exporting}
          onPress={promptExportConfirmation}
        />
      ) : (
        <View style={styles.expiredBox}>
          <Text style={styles.expiredText}>{eligibility.reason}</Text>
        </View>
      )}

      {exporting ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.purple} />
          <Muted>Compiling participants, payment proofs, and chat archive into PDF…</Muted>
        </View>
      ) : null}

      {exportResult ? (
        <View style={styles.successBox}>
          <Text style={styles.successTitle}>PDF export ready</Text>
          <Text style={styles.successMeta}>
            {exportResult.summary.participants} participants · {exportResult.summary.verifiedPayments}/
            {exportResult.summary.totalPayments} verified payments (₹
            {Number(exportResult.summary.totalPaymentAmount).toLocaleString("en-IN")}) ·{" "}
            {exportResult.summary.messages} group messages
          </Text>
          <Text style={styles.privacyNote}>
            Contains personal traveller data. Private download link expires in 5 minutes and does not delay deletion.
          </Text>
          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <Button label="Download PDF" onPress={() => void openDownload()} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Share PDF" tone="ghost" onPress={() => void sharePdf()} />
            </View>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorWrap}>
          <ErrorText>{error}</ErrorText>
          {eligibility.allowed && !exporting ? (
            <Pressable onPress={() => void runExport()} hitSlop={8}>
              <Text style={styles.retryText}>Retry export</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  scheduleBox: {
    backgroundColor: colors.bgSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  scheduleLabel: { fontWeight: "700", color: colors.ink },
  scheduleLine: { fontSize: 13.5, color: colors.ink },
  remainingLine: { fontSize: 13.5, fontWeight: "700", color: colors.purpleDark },
  remainingExpired: { color: colors.danger },
  splitInfo: { gap: 8 },
  infoBlock: {
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  infoHeadingDelete: { fontSize: 12.5, fontWeight: "700", color: colors.danger },
  infoHeadingKeep: { fontSize: 12.5, fontWeight: "700", color: colors.success },
  expiredBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  expiredText: { color: colors.danger, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
    gap: 8,
  },
  successTitle: { fontSize: 14, fontWeight: "700", color: colors.success },
  successMeta: { fontSize: 12.5, fontWeight: "600", color: colors.ink },
  privacyNote: { fontSize: 11.5, color: colors.muted, lineHeight: 16 },
  actionRow: { flexDirection: "row", gap: 8 },
  errorWrap: { gap: 6 },
  retryText: { fontSize: 13, fontWeight: "700", color: colors.purple },
});

