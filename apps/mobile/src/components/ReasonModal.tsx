import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { homeTheme } from "@/src/theme";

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
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              multiline
              style={styles.input}
              editable={!busy}
            />
          </View>
          {localError ? <Text style={styles.error}>{localError}</Text> : null}
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={busy}
              style={({ pressed }) => [
                styles.confirmBtn,
                tone === "primary" && styles.confirmBtnPrimary,
                busy && { opacity: 0.65 },
                pressed && !busy && { opacity: 0.9 },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
              ) : (
                <Text style={styles.confirmBtnText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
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
    padding: 20,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    padding: 18,
    gap: 12,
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
  field: { gap: 6 },
  label: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    backgroundColor: "#FAF9FD",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 76,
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
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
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
  confirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#B42318",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnPrimary: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  confirmBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});

