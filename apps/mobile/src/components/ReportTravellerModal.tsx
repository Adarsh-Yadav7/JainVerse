import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

const REPORT_REASONS = [
  "Misconduct or harassment",
  "Payment fraud or dispute",
  "Fake or misleading details",
  "No-show or Yatra rule violation",
  "Spam or abusive requests",
  "Other",
] as const;

type Props = {
  visible: boolean;
  travellerId: string | null;
  travellerName: string;
  yatraId: string;
  onCancel: () => void;
  onSubmitted: (travellerName: string) => void;
};

export function ReportTravellerModal({
  visible,
  travellerId,
  travellerName,
  yatraId,
  onCancel,
  onSubmitted,
}: Props) {
  const [reason, setReason] = useState<string>("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setReason("");
      setDescription("");
      setError(null);
      setBusy(false);
    }
  }, [visible, travellerId]);

  async function submit() {
    if (!travellerId) return;
    if (!reason.trim()) {
      setError("Please select a reason before submitting.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc<string>("submit_traveller_report", {
        p_traveller_id: travellerId,
        p_yatra_id: yatraId,
        p_reason: reason,
        p_description: description.trim() || null,
      });
      onSubmitted(travellerName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Report {travellerName || "traveller"}</Text>
            <Text style={styles.subtitle}>
              This report is sent privately to JainVerse Admin for review. Submitting a report does not automatically block the traveller.
            </Text>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Select reason *</Text>
              <View style={styles.chipWrap}>
                {REPORT_REASONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <Pressable
                      key={item}
                      onPress={() => {
                        setReason(item);
                        if (error) setError(null);
                      }}
                      style={[styles.chip, selected && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextActive]}>{item}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Description / evidence (optional)</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Provide details, chat dates, or payment proof references..."
                placeholderTextColor={colors.muted}
                multiline
                editable={!busy}
                style={styles.input}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button label="Cancel" tone="ghost" onPress={onCancel} busy={false} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Submit report" tone="danger" busy={busy} onPress={() => void submit()} />
              </View>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 14, 36, 0.52)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 18,
    maxHeight: "86%",
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.ink },
  subtitle: { fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  input: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 84,
    color: colors.ink,
    textAlignVertical: "top",
  },
  error: { color: colors.danger, fontSize: 13 },
  actions: { flexDirection: "row", gap: 10 },
});

