import { formatDateDigitsInput, formatReadableDdmmyyyy } from "@jain-yatra/shared";
import { useEffect, useRef, type ComponentRef } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "@/src/theme";

type Props = {
  label: string;
  value: string;
  onChangeText: (formatted: string) => void;
  placeholder?: string;
};

export function DateAutoInput({
  label,
  value,
  onChangeText,
  placeholder = "DD-MM-YYYY",
}: Props) {
  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const pendingCursorRef = useRef<number | null>(null);

  useEffect(() => {
    const pos = pendingCursorRef.current;
    if (pos == null) return;
    pendingCursorRef.current = null;
    const clamped = Math.min(pos, value.length);
    requestAnimationFrame(() => {
      inputRef.current?.setSelection(clamped, clamped);
    });
  }, [value]);

  function handleChange(nextText: string) {
    const formatted = formatDateDigitsInput(nextText, value);
    if (formatted !== nextText) {
      pendingCursorRef.current = formatted.length;
    }
    onChangeText(formatted);
  }

  const isCompleteLength = value.length === 10;
  const readable = isCompleteLength ? formatReadableDdmmyyyy(value) : null;
  const showInvalid = isCompleteLength && !readable;

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType="number-pad"
        contextMenuHidden
        textContentType="none"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        style={[styles.input, showInvalid && styles.inputInvalid]}
      />
      {readable ? <Text style={styles.validHint}>✓ {readable}</Text> : null}
      {showInvalid ? (
        <Text style={styles.invalidHint}>Enter a valid calendar date (DD-MM-YYYY).</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.ink,
    fontSize: 15,
  },
  inputInvalid: {
    borderColor: colors.danger,
  },
  validHint: {
    color: colors.purpleDark,
    fontSize: 12,
    fontWeight: "600",
  },
  invalidHint: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "600",
  },
});
