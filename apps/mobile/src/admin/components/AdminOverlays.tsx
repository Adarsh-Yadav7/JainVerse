import { type ReactNode, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckOutlineIcon, CloseIcon, SlidersIcon } from "@/src/admin/components/AdminIcons";
import { AdminButton, AdminInput } from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";

export type FilterSegmentOption<T extends string> = {
  key: T;
  label: string;
  count?: number;
};

export function AdminFilterBar<T extends string>({
  options,
  value,
  onChange,
  onOpenFilters,
  activeFilterCount = 0,
  sortLabel,
}: {
  options: FilterSegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  onOpenFilters?: () => void;
  activeFilterCount?: number;
  sortLabel?: string;
}) {
  return (
    <View style={s.filterBarWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={s.segmentTrack}
      >
        {options.map((opt) => {
          const active = opt.key === value;
          return (
            <Pressable
              key={opt.key}
              onPress={() => onChange(opt.key)}
              accessibilityRole="tab"
              accessibilityState={active ? { selected: true } : {}}
              style={({ pressed }) => [
                s.segmentItem,
                active && s.segmentItemActive,
                pressed && !active && { opacity: 0.78 },
              ]}
            >
              <Text style={[s.segmentText, active && s.segmentTextActive]} numberOfLines={1}>
                {opt.label}
                {typeof opt.count === "number" ? ` (${opt.count})` : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {onOpenFilters ? (
        <Pressable
          onPress={onOpenFilters}
          accessibilityRole="button"
          accessibilityLabel="Open filters and sort"
          style={({ pressed }) => [
            s.filterTrigger,
            activeFilterCount > 0 && s.filterTriggerActive,
            pressed && { opacity: 0.78 },
          ]}
        >
          <SlidersIcon
            color={activeFilterCount > 0 ? adminColors.primary : adminColors.deepPurple}
            size={14}
          />
          <Text
            style={[
              s.filterTriggerText,
              activeFilterCount > 0 && { color: adminColors.primary },
            ]}
            numberOfLines={1}
          >
            {sortLabel && activeFilterCount === 0
              ? sortLabel
              : activeFilterCount > 0
                ? `Filters (${activeFilterCount})`
                : "Filters"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export type FilterGroupConfig = {
  title: string;
  options: { key: string; label: string }[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  allowClear?: boolean;
};

export function AdminFilterSheet({
  visible,
  title = "Filters & sorting",
  groups,
  extraContent,
  onReset,
  onClose,
}: {
  visible: boolean;
  title?: string;
  groups: FilterGroupConfig[];
  extraContent?: ReactNode;
  onReset?: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView edges={["bottom"]} style={s.sheet}>
          <View style={s.sheetHandle} />
          <View style={s.sheetHeader}>
            <Text style={adminType.sectionHeading}>{title}</Text>
            <View style={s.sheetHeaderActions}>
              {onReset ? (
                <Pressable onPress={onReset} hitSlop={8}>
                  <Text style={s.resetLink}>Reset</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={onClose}
                hitSlop={8}
                style={s.sheetCloseBtn}
                accessibilityLabel="Close filters"
              >
                <CloseIcon color={adminColors.deepPurple} size={15} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={{ maxHeight: 440 }}
            contentContainerStyle={s.sheetBody}
            showsVerticalScrollIndicator={false}
          >
            {groups.map((grp) => (
              <View key={grp.title} style={s.filterGroup}>
                <Text style={adminType.label}>{grp.title}</Text>
                <View style={s.optionWrap}>
                  {grp.allowClear !== false ? (
                    <Pressable
                      onPress={() => grp.onSelect(null)}
                      style={[s.optionChip, grp.selected === null && s.optionChipActive]}
                    >
                      <Text
                        style={[
                          s.optionChipText,
                          grp.selected === null && s.optionChipTextActive,
                        ]}
                      >
                        All
                      </Text>
                    </Pressable>
                  ) : null}
                  {grp.options.map((opt) => {
                    const active = grp.selected === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() =>
                          grp.onSelect(
                            active && grp.allowClear !== false ? null : opt.key,
                          )
                        }
                        style={[s.optionChip, active && s.optionChipActive]}
                      >
                        <Text
                          style={[
                            s.optionChipText,
                            active && s.optionChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            {extraContent}
          </ScrollView>

          <AdminButton label="Apply filters" onPress={onClose} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export type ActionMenuItem = {
  label: string;
  subtitle?: string;
  tone?: "default" | "destructive" | "primary";
  disabled?: boolean;
  onPress: () => void;
};

export function AdminActionMenu({
  visible,
  title,
  subtitle,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  actions: ActionMenuItem[];
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView edges={["bottom"]} style={s.sheet}>
          <View style={s.sheetHandle} />
          <View style={s.sheetHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={adminType.sectionHeading} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={adminType.supporting} numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={s.sheetCloseBtn}
              accessibilityLabel="Close menu"
            >
              <CloseIcon color={adminColors.deepPurple} size={15} />
            </Pressable>
          </View>

          <View style={{ gap: 7 }}>
            {actions.map((item) => {
              const color =
                item.tone === "destructive"
                  ? adminColors.destructive
                  : item.tone === "primary"
                    ? adminColors.primary
                    : adminColors.foreground;
              return (
                <Pressable
                  key={item.label}
                  disabled={item.disabled}
                  onPress={() => {
                    onClose();
                    item.onPress();
                  }}
                  style={({ pressed }) => [
                    s.menuRow,
                    item.tone === "destructive" && s.menuRowDestructive,
                    item.disabled && { opacity: 0.45 },
                    pressed && { opacity: 0.75 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[s.menuLabel, { color }]}>{item.label}</Text>
                    {item.subtitle ? (
                      <Text style={adminType.supporting}>{item.subtitle}</Text>
                    ) : null}
                  </View>
                  {item.tone === "primary" ? (
                    <CheckOutlineIcon color={adminColors.primary} size={15} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <AdminButton label="Cancel" variant="outline" onPress={onClose} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function AdminConfirmationDialog({
  visible,
  title,
  subtitle,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "destructive",
  withReason = false,
  reasonRequired = true,
  reasonLabel = "Reason *",
  reasonPlaceholder = "Enter reason...",
  busy = false,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "destructive";
  withReason?: boolean;
  reasonRequired?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setReason("");
      setErr(null);
    }
  }, [visible]);

  function submit() {
    const trimmed = reason.trim();
    if (withReason && reasonRequired && trimmed.length < 3) {
      setErr("Please enter a short reason (at least 3 characters).");
      return;
    }
    setErr(null);
    onConfirm(trimmed);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={s.dialogBackdrop}
      >
        <View style={s.dialogCard}>
          <View style={{ gap: 4 }}>
            <Text style={adminType.sectionHeading}>{title}</Text>
            {subtitle ? <Text style={adminType.supporting}>{subtitle}</Text> : null}
          </View>

          {withReason ? (
            <AdminInput
              label={reasonLabel}
              value={reason}
              onChangeText={(text) => {
                setReason(text);
                if (err) setErr(null);
              }}
              placeholder={reasonPlaceholder}
              multiline
              error={err}
            />
          ) : null}

          <View style={s.dialogActions}>
            <View style={{ flex: 1 }}>
              <AdminButton
                label={cancelLabel}
                variant="outline"
                disabled={busy}
                onPress={onCancel}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AdminButton
                label={confirmLabel}
                variant={tone === "destructive" ? "destructive" : "primary"}
                busy={busy}
                onPress={submit}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  filterBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  segmentTrack: {
    gap: 7,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "center",
  },
  segmentItem: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: adminColors.surface,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  segmentItemActive: {
    backgroundColor: adminColors.primary,
    borderColor: adminColors.primary,
  },
  segmentText: {
    fontFamily: adminFonts.medium,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "500",
    color: adminColors.foreground,
  },
  segmentTextActive: {
    fontFamily: adminFonts.semibold,
    fontWeight: "600",
    color: adminColors.primaryForeground,
  },
  filterTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: adminColors.surface,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  filterTriggerActive: {
    backgroundColor: adminColors.secondary,
    borderColor: "#DFD4F3",
  },
  filterTriggerText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: adminColors.deepPurple,
  },
  backdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: adminColors.surface,
    borderTopLeftRadius: adminRadii.sheet,
    borderTopRightRadius: adminRadii.sheet,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 13,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: adminColors.borderStrong,
    marginBottom: 2,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sheetHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: adminColors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  resetLink: {
    fontFamily: adminFonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: adminColors.primary,
  },
  sheetBody: {
    gap: 14,
    paddingBottom: 6,
  },
  filterGroup: { gap: 8 },
  optionWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  optionChipActive: {
    backgroundColor: adminColors.primary,
    borderColor: adminColors.primary,
  },
  optionChipText: {
    fontFamily: adminFonts.medium,
    fontSize: 12,
    fontWeight: "500",
    color: adminColors.foreground,
  },
  optionChipTextActive: {
    fontFamily: adminFonts.semibold,
    fontWeight: "600",
    color: adminColors.primaryForeground,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: adminRadii.input,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.background,
  },
  menuRowDestructive: {
    backgroundColor: adminColors.destructiveSoft,
    borderColor: adminColors.destructiveBorder,
  },
  menuLabel: {
    fontFamily: adminFonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "center",
    padding: 18,
  },
  dialogCard: {
    backgroundColor: adminColors.surface,
    borderRadius: adminRadii.card,
    padding: 18,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 12,
  },
  dialogActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
});
