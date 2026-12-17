import type { LegalDocumentKey, LegalDocumentRecord } from "@jain-yatra/shared";
import { router } from "expo-router";
import { Check, ChevronRight, FileText } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { homeTheme } from "@/src/theme";

export function openLegalDocumentScreen(documentKey: LegalDocumentKey) {
  router.push({
    pathname: "/legal-document",
    params: { key: documentKey },
  });
}

export function LegalCheckboxRow({
  checked,
  onToggle,
  children,
  disabled = false,
  accessibilityLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        s.checkRow,
        checked && s.checkRowActive,
        pressed && !disabled && { opacity: 0.9 },
        disabled && { opacity: 0.6 },
      ]}
    >
      <View style={[s.checkbox, checked && s.checkboxChecked]}>
        {checked ? <Check size={14} strokeWidth={2.7} color={homeTheme.colors.WHITE} /> : null}
      </View>
      <View style={s.checkLabelWrap}>{children}</View>
    </Pressable>
  );
}

export function InlineDocLink({
  label,
  documentKey,
}: {
  label: string;
  documentKey: LegalDocumentKey;
}) {
  return (
    <Text
      style={s.inlineLink}
      onPress={(e) => {
        e.stopPropagation();
        openLegalDocumentScreen(documentKey);
      }}
      accessibilityRole="link"
      accessibilityLabel={`Open ${label}`}
    >
      {label}
    </Text>
  );
}

export function LegalDocumentRow({
  doc,
  badgeText,
  badgeTone = "neutral",
  onPress,
}: {
  doc: Pick<LegalDocumentRecord, "document_key" | "title" | "description" | "version">;
  badgeText?: string | null;
  badgeTone?: "neutral" | "success" | "warning";
  onPress?: () => void;
}) {
  const tone =
    badgeTone === "success"
      ? { bg: "#ECFDF3", fg: homeTheme.colors.SUCCESS }
      : badgeTone === "warning"
        ? { bg: "#FEF7E6", fg: "#B45309" }
        : { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };

  return (
    <Pressable
      onPress={onPress ?? (() => openLegalDocumentScreen(doc.document_key))}
      style={({ pressed }) => [s.docCard, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`Open ${doc.title}`}
    >
      <View style={s.docIconBox}>
        <FileText size={17} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
      </View>
      <View style={s.docTextCol}>
        <View style={s.docTitleRow}>
          <Text style={s.docTitle} numberOfLines={1}>
            {doc.title}
          </Text>
          <View style={s.versionPill}>
            <Text style={s.versionText}>v{doc.version}</Text>
          </View>
        </View>
        <Text style={s.docDesc} numberOfLines={2}>
          {doc.description}
        </Text>
        {badgeText ? (
          <View style={[s.statusBadge, { backgroundColor: tone.bg }]}>
            <Text style={[s.statusBadgeText, { color: tone.fg }]}>{badgeText}</Text>
          </View>
        ) : null}
      </View>
      <ChevronRight size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
  },
  checkRowActive: {
    borderColor: "#CBB8F4",
    backgroundColor: "#FAF7FF",
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.8,
    borderColor: "#B7AECB",
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: {
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  checkLabelWrap: {
    flex: 1,
    gap: 2,
  },
  inlineLink: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  docCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  docIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  docTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  docTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  docTitle: {
    flexShrink: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 14.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  versionPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  versionText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 10.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  docDesc: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    marginTop: 2,
  },
  statusBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    fontSize: 10.5,
  },
});
