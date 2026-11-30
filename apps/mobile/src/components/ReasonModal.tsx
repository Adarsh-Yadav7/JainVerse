import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/src/components/ui";
import { colors } from "@/src/theme";

type ReasonModalProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  required?: boolean;
  busy?: boolean;
  initialValue?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
};

/**
 * Reusable confirmation + reason prompt modal for sensitive Admin actions
 * (blocking, cancelling, moderating, and initiating refunds).
 */
export function ReasonModal({
  visible,
  title,
  subtitle,
  label = "Reason *",
  placeholder = "Enter reason...",
  confirmLabel = "Confirm",
  tone = "danger",
  required = true,
  busy = false,
  initialValue = "",
  onCancel,
  onConfirm,
}: ReasonModalProps) {
  const [value, setValue] = useState(initialValue);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setValue(initialValue);
      setLocalError(null);
    }
  }, [visible, initialValue]);

  function submit() {
    const trimmed = value.trim();
    if (required && !trimmed) {
      setLocalError("Please enter a reason before continuing.");
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <View style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
              value={value}
              onChangeText={(text) => {
                setValue(text);
                if (localError) setLocalError(null);
              }}
              placeholder={placeholder}
              placeholderTextColor={colors.muted}
              multiline
              style={styles.input}
              editable={!busy}
            />
          </View>
          {localError ? <Text style={styles.error}>{localError}</Text> : null}
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <Button label="Cancel" tone="ghost" onPress={onCancel} busy={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={confirmLabel} tone={tone} busy={busy} onPress={submit} />
            </View>
          </View>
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
    padding: 20,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.ink },
  subtitle: { fontSize: 13.5, lineHeight: 19, color: colors.muted },
  field: { gap: 6 },
  label: { fontSize: 13.5, fontWeight: "600", color: colors.ink },
  input: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 76,
    color: colors.ink,
    textAlignVertical: "top",
  },
  error: { color: colors.danger, fontSize: 13 },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
});

