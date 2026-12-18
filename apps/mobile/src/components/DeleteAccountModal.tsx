import { AlertTriangle, Check, Trash2, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { invoke } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type DeleteAccountModalProps = {
  visible: boolean;
  roleLabel?: "Traveller" | "Organiser";
  onClose: () => void;
  onDeleted: () => Promise<void> | void;
};

/**
 * Shared confirmation modal for permanent in-app account deletion (App Store Guideline 5.1.1(v)).
 */
export function DeleteAccountModal({
  visible,
  roleLabel = "Traveller",
  onClose,
  onDeleted,
}: DeleteAccountModalProps) {
  const insets = useSafeAreaInsets();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setConfirmed(false);
      setBusy(false);
      setError(null);
    }
  }, [visible]);

  async function handleConfirmDelete() {
    if (!confirmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await invoke<{ deleted: boolean; mode: string }>("delete-account", { confirm: true });
      await onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete your account.");
      setBusy(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <Pressable
        style={s.backdrop}
        onPress={() => {
          if (!busy) onClose();
        }}
      >
        <Pressable
          style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={s.handle} />

          <View style={s.header}>
            <View style={s.titleRow}>
              <View style={s.warnBadge}>
                <AlertTriangle size={17} strokeWidth={2} color="#B42318" />
              </View>
              <Text style={s.title}>Delete {roleLabel} Account?</Text>
            </View>
            <Pressable
              onPress={() => {
                if (!busy) onClose();
              }}
              hitSlop={8}
              style={s.closeBtn}
              disabled={busy}
            >
              <X size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            </Pressable>
          </View>

          <Text style={s.body}>
            Your profile information, photo, saved preferences, notification tokens, and pending
            interest requests will be permanently deleted or anonymised.
          </Text>

          <View style={s.noteBox}>
            <Text style={s.noteText}>
              Payment receipts, completed booking history, and legal consent records may be retained
              anonymised where required for accounting and legal compliance.
            </Text>
          </View>

          <Pressable
            onPress={() => {
              if (!busy) setConfirmed((prev) => !prev);
            }}
            style={s.checkRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmed }}
          >
            <View style={[s.checkbox, confirmed && s.checkboxChecked]}>
              {confirmed ? <Check size={13} strokeWidth={2.5} color={homeTheme.colors.WHITE} /> : null}
            </View>
            <Text style={s.checkLabel}>
              I understand that deleting my account is permanent and cannot be undone.
            </Text>
          </Pressable>

          {error ? (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={s.actions}>
            <Pressable
              onPress={onClose}
              disabled={busy}
              style={({ pressed }) => [s.cancelBtn, pressed && !busy && { opacity: 0.85 }]}
            >
              <Text style={s.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleConfirmDelete()}
              disabled={!confirmed || busy}
              style={({ pressed }) => [
                s.deleteBtn,
                (!confirmed || busy) && s.deleteBtnDisabled,
                pressed && confirmed && !busy && { opacity: 0.9 },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
              ) : (
                <>
                  <Trash2 size={15} strokeWidth={2} color={homeTheme.colors.WHITE} />
                  <Text style={s.deleteText}>Delete Account</Text>
                </>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.42)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  warnBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    flex: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  noteBox: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    padding: 11,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: homeTheme.colors.SECONDARY_TEXT,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    backgroundColor: homeTheme.colors.WHITE,
  },
  checkboxChecked: {
    backgroundColor: "#B42318",
    borderColor: "#B42318",
  },
  checkLabel: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  deleteBtn: {
    flex: 1.3,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#B42318",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  deleteBtnDisabled: {
    backgroundColor: "#D9D5E0",
  },
  deleteText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});
