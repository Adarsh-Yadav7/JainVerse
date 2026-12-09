import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StorageImage } from "@/src/components/StorageImage";
import { ChevronLeftIcon, CloseIcon, SearchOutlineIcon } from "@/src/admin/components/AdminIcons";
import { AdminTopBar } from "@/src/admin/components/AdminTopBar";
import {
  adminColors,
  adminFonts,
  adminRadii,
  adminShadows,
  adminSpacing,
  adminType,
} from "@/src/admin/theme";

export function AdminScreen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  inTabs = false,
  topBar,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  inTabs?: boolean;
  topBar?: {
    title: string;
    onBack?: () => void;
    right?: ReactNode;
    showUtilityActions?: boolean;
  };
  footer?: ReactNode;
}) {
  const bottomPad = inTabs ? 24 : adminSpacing.pageBottom;

  const content = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPad }]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={adminColors.primary}
            colors={[adminColors.primary]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[s.scrollContent, { flex: 1, paddingBottom: bottomPad }]}>{children}</View>
  );

  const safeEdges: ("top" | "bottom" | "left" | "right")[] = inTabs
    ? ["left", "right"]
    : topBar
      ? ["left", "right", "bottom"]
      : ["top", "left", "right", "bottom"];

  return (
    <SafeAreaView style={s.safe} edges={safeEdges}>
      {topBar ? (
        <AdminTopBar
          variant="detail"
          title={topBar.title}
          onBack={topBar.onBack}
          right={topBar.right}
          showUtilityActions={topBar.showUtilityActions}
        />
      ) : null}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {content}
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AdminPageHeader({
  kicker,
  title,
  subtitle,
  showBack = false,
  onBack,
  right,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={s.headerWrap}>
      {(showBack || kicker || right) ? (
        <View style={s.headerTopRow}>
          <View style={s.headerLeftTop}>
            {showBack ? (
              <Pressable
                onPress={() => {
                  if (onBack) onBack();
                  else if (router.canGoBack()) router.back();
                  else router.replace("/admin/home");
                }}
                style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <ChevronLeftIcon color={adminColors.foreground} size={17} />
                <Text style={s.backText}>Back</Text>
              </Pressable>
            ) : kicker ? (
              <Text style={adminType.kicker}>{kicker}</Text>
            ) : null}
          </View>
          {right ? <View style={s.headerRight}>{right}</View> : null}
        </View>
      ) : null}

      {showBack && kicker ? <Text style={[adminType.kicker, { marginTop: 4 }]}>{kicker}</Text> : null}
      <Text style={adminType.pageTitle} numberOfLines={2}>
        {title}
      </Text>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function AdminSectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={s.sectionHeader}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={adminType.sectionHeading} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[adminType.supporting, { marginTop: 2 }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          style={({ pressed }) => [s.sectionLinkBtn, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={s.sectionLinkText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AdminCard({
  children,
  variant = "default",
  style,
}: {
  children: ReactNode;
  variant?: "default" | "tinted" | "muted";
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        s.card,
        variant === "tinted" && s.cardTinted,
        variant === "muted" && s.cardMuted,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function AdminMetricCard({
  label,
  value,
  hint,
  accent = false,
  onPress,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
  onPress?: () => void;
}) {
  const inner = (
    <View style={[s.metricCard, accent && s.metricCardAccent]}>
      <Text style={[s.metricValue, accent && s.metricValueAccent]} numberOfLines={1} adjustsFontSizeToFit>
        {String(value)}
      </Text>
      <Text style={s.metricLabel} numberOfLines={2}>
        {label}
      </Text>
      {hint ? (
        <Text style={s.metricHint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ width: "48.3%" }, pressed && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={[s.metricCard, { width: "100%" }, accent && s.metricCardAccent]}>
        <Text style={[s.metricValue, accent && s.metricValueAccent]} numberOfLines={1} adjustsFontSizeToFit>
          {String(value)}
        </Text>
        <Text style={s.metricLabel} numberOfLines={2}>
          {label}
        </Text>
        {hint ? (
          <Text style={s.metricHint} numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export type AdminButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";

export function AdminButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  busy = false,
  disabled = false,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: AdminButtonVariant;
  size?: "sm" | "md";
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = busy || disabled;
  const textColor =
    variant === "primary" || variant === "destructive"
      ? adminColors.primaryForeground
      : variant === "secondary"
        ? adminColors.deepPurple
        : adminColors.foreground;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy }}
      style={({ pressed }) => [
        s.btnBase,
        size === "sm" && s.btnSm,
        variant === "primary" && s.btnPrimary,
        variant === "secondary" && s.btnSecondary,
        variant === "outline" && s.btnOutline,
        variant === "ghost" && s.btnGhost,
        variant === "destructive" && s.btnDestructive,
        isDisabled && s.btnDisabled,
        pressed && !isDisabled && s.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={s.btnInner}>
          {icon}
          <Text
            style={[s.btnText, size === "sm" && s.btnTextSm, { color: textColor }]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function AdminInput({
  label,
  helper,
  error,
  multiline,
  style,
  ...rest
}: TextInputProps & {
  label?: string;
  helper?: string;
  error?: string | null;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={s.fieldWrap}>
      {label ? <Text style={adminType.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={adminColors.mutedForeground}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        style={[
          s.input,
          multiline && s.inputMultiline,
          focused && s.inputFocused,
          Boolean(error) && s.inputError,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={s.fieldError}>{error}</Text>
      ) : helper ? (
        <Text style={adminType.supporting}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function AdminSearchBar({
  value,
  onChangeText,
  placeholder = "Search…",
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[s.searchWrap, focused && s.inputFocused]}>
      <SearchOutlineIcon color={adminColors.mutedForeground} size={17} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={adminColors.mutedForeground}
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.searchInput}
        accessibilityLabel={placeholder}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText("")}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          style={s.clearBtn}
        >
          <CloseIcon color={adminColors.mutedForeground} size={14} />
        </Pressable>
      ) : null}
    </View>
  );
}

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "destructive" | "info";

export function inferStatusTone(status: string): BadgeTone {
  const sNorm = status.trim().toLowerCase();
  if (["verified", "active", "published", "successful", "confirmed", "resolved", "completed"].includes(sNorm)) {
    return "success";
  }
  if (["pending", "under_review", "reviewed", "initiated", "refund_initiated", "waitlisted", "draft"].includes(sNorm)) {
    return "warning";
  }
  if (["blocked", "suspended", "revoked", "failed", "cancelled", "hidden", "dismissed", "removed", "rejected"].includes(sNorm)) {
    return "destructive";
  }
  if (["action_taken", "refunded", "featured", "approved"].includes(sNorm)) {
    return "info";
  }
  return "neutral";
}

const BADGE_STYLES: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  neutral: { bg: adminColors.muted, border: adminColors.border, text: adminColors.mutedForeground },
  primary: { bg: adminColors.secondary, border: "#DCD0F2", text: adminColors.deepPurple },
  success: { bg: adminColors.successSoft, border: adminColors.successBorder, text: adminColors.success },
  warning: { bg: adminColors.warningSoft, border: adminColors.warningBorder, text: adminColors.warning },
  destructive: {
    bg: adminColors.destructiveSoft,
    border: adminColors.destructiveBorder,
    text: adminColors.destructive,
  },
  info: { bg: adminColors.infoSoft, border: adminColors.infoBorder, text: adminColors.info },
};

export function AdminStatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const resolved = tone ?? inferStatusTone(label);
  const palette = BADGE_STYLES[resolved];
  const formatted = label.replace(/_/g, " ");

  return (
    <View style={[s.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[s.badgeText, { color: palette.text }]} numberOfLines={1}>
        {formatted}
      </Text>
    </View>
  );
}

export function AdminAvatar({
  name,
  path,
  size = 42,
}: {
  name?: string | null;
  path?: string | null;
  size?: number;
}) {
  const clean = (name || "JV").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();

  const fallback = (
    <View
      style={[
        s.avatarFallback,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[s.avatarText, { fontSize: Math.max(12, Math.round(size * 0.36)) }]}>
        {initials}
      </Text>
    </View>
  );

  if (!path) return fallback;

  return (
    <StorageImage
      bucket="yatra-media"
      path={path}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: adminColors.secondary,
      }}
      contentFit="cover"
      fallback={fallback}
    />
  );
}

export function AdminBanner({
  tone = "info",
  message,
  onDismiss,
}: {
  tone?: "success" | "warning" | "destructive" | "info";
  message: string | null | undefined;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const palette = BADGE_STYLES[tone];

  return (
    <View style={[s.banner, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[s.bannerText, { color: palette.text }]}>{message}</Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss">
          <CloseIcon color={palette.text} size={14} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: adminColors.background },
  scrollContent: {
    paddingHorizontal: adminSpacing.pageX,
    paddingTop: adminSpacing.pageTop,
    gap: 14,
  },
  headerWrap: { gap: 4, marginBottom: 2 },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 36,
  },
  headerLeftTop: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: adminRadii.button,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  backText: {
    fontFamily: adminFonts.body,
    fontSize: 13.5,
    fontWeight: "600",
    color: adminColors.foreground,
  },
  subtitle: {
    ...adminType.supporting,
    fontSize: 13.5,
    lineHeight: 19,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 6,
  },
  sectionLinkBtn: { paddingVertical: 4, paddingHorizontal: 2 },
  sectionLinkText: {
    fontFamily: adminFonts.body,
    fontSize: 13,
    fontWeight: "600",
    color: adminColors.primary,
  },
  card: {
    backgroundColor: adminColors.background,
    borderRadius: adminRadii.card,
    padding: adminSpacing.cardPadding,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 10,
    ...adminShadows.card,
  },
  cardTinted: {
    backgroundColor: adminColors.secondary,
    borderColor: "#DFD4F3",
  },
  cardMuted: {
    backgroundColor: adminColors.muted,
    borderColor: adminColors.border,
  },
  metricCard: {
    width: "48.3%",
    backgroundColor: adminColors.background,
    borderRadius: adminRadii.card,
    padding: 14,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 4,
    ...adminShadows.card,
  },
  metricCardAccent: {
    backgroundColor: adminColors.secondary,
    borderColor: "#DFD4F3",
  },
  metricValue: {
    fontFamily: adminFonts.heading,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    color: adminColors.foreground,
    fontVariant: ["tabular-nums"],
  },
  metricValueAccent: {
    color: adminColors.deepPurple,
  },
  metricLabel: {
    fontFamily: adminFonts.body,
    fontSize: 12.5,
    lineHeight: 16.5,
    fontWeight: "500",
    color: adminColors.mutedForeground,
  },
  metricHint: {
    fontFamily: adminFonts.body,
    fontSize: 11.5,
    color: adminColors.primary,
    fontWeight: "600",
    marginTop: 2,
  },
  btnBase: {
    minHeight: 44,
    borderRadius: adminRadii.button,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSm: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  btnPrimary: {
    backgroundColor: adminColors.primary,
  },
  btnSecondary: {
    backgroundColor: adminColors.secondary,
    borderWidth: 1,
    borderColor: "#DFD4F3",
  },
  btnOutline: {
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.borderStrong,
  },
  btnGhost: {
    backgroundColor: "transparent",
  },
  btnDestructive: {
    backgroundColor: adminColors.destructive,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  btnInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnText: {
    fontFamily: adminFonts.body,
    fontSize: 14.5,
    fontWeight: "600",
  },
  btnTextSm: {
    fontSize: 13,
  },
  fieldWrap: { gap: 6 },
  input: {
    fontFamily: adminFonts.body,
    fontSize: 14.5,
    color: adminColors.foreground,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    borderRadius: adminRadii.input,
    paddingHorizontal: 13,
    paddingVertical: 11,
    minHeight: 44,
  },
  inputMultiline: {
    minHeight: 88,
    paddingTop: 11,
  },
  inputFocused: {
    borderColor: adminColors.primary,
  },
  inputError: {
    borderColor: adminColors.destructive,
  },
  fieldError: {
    fontFamily: adminFonts.body,
    fontSize: 12.5,
    color: adminColors.destructive,
    fontWeight: "500",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
    borderRadius: adminRadii.input,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: adminFonts.body,
    fontSize: 14.5,
    color: adminColors.foreground,
    paddingVertical: 9,
  },
  clearBtn: {
    padding: 4,
    borderRadius: 999,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: adminRadii.badge,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontFamily: adminFonts.body,
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  avatarFallback: {
    backgroundColor: adminColors.secondary,
    borderWidth: 1,
    borderColor: "#DFD4F3",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: adminFonts.heading,
    fontWeight: "700",
    color: adminColors.deepPurple,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: adminRadii.input,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  bannerText: {
    flex: 1,
    fontFamily: adminFonts.body,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "500",
  },
  pressed: { opacity: 0.78 },
});
