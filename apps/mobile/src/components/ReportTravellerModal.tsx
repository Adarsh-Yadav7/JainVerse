import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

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
                placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                multiline
                editable={!busy}
                style={styles.input}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.actions}>
              <Pressable
                onPress={onCancel}
                style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void submit()}
                disabled={busy}
                style={({ pressed }) => [
                  styles.submitBtn,
                  busy && { opacity: 0.65 },
                  pressed && !busy && { opacity: 0.9 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={styles.submitBtnText}>Submit report</Text>
                )}
              </Pressable>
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
    backgroundColor: "rgba(31, 22, 54, 0.5)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    padding: 18,
    maxHeight: "86%",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 17,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  label: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FAF9FD",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: { color: homeTheme.colors.WHITE },
  input: {
    backgroundColor: "#FAF9FD",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 84,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlignVertical: "top",
  },
  error: {
    fontFamily: homeTheme.fonts.medium,
    color: "#B42318",
    fontSize: 12.5,
  },
  actions: { flexDirection: "row", gap: 10 },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#B42318",
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});

