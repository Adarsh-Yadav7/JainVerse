import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StorageImage } from "@/src/components/StorageImage";
import { ChevronLeftIcon, CloseIcon, SearchOutlineIcon } from "@/src/admin/components/AdminIcons";
import { getAdminBottomClearance } from "@/src/admin/components/AdminNavigation";
import { AdminTopBar } from "@/src/admin/components/AdminTopBar";
import {
  adminColors,
  adminFonts,
  adminRadii,
  adminShadows,
  adminSpacing,
  adminType,
} from "@/src/admin/theme";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { homeTheme } from "@/src/theme";

export function AdminScreen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  inTabs = false,
  topBar,
  header,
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
  header?: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();
  const bottomPad = inTabs
    ? getAdminBottomClearance(insets.bottom) + 18
    : Math.max(insets.bottom, 16) + 24;

  const headerBlock = header ? (
    <LinearGradient
      colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[s.heroGradient, { paddingTop: navbarHeight + 10 }]}
    >
      {header}
    </LinearGradient>
  ) : (
    <LinearGradient
      colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={{ height: navbarHeight + 8 }}
    />
  );

  const innerContent = (
    <>
      {headerBlock}
      <View style={s.bodyContainer}>{children}</View>
    </>
  );

  const content = scroll ? (
    <Animated.ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPad }]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={adminColors.primary}
            colors={[adminColors.primary]}
            progressViewOffset={navbarHeight}
          />
        ) : undefined
      }
    >
      {innerContent}
    </Animated.ScrollView>
  ) : (
    <View style={[s.scrollContent, { flex: 1, paddingBottom: bottomPad }]}>{innerContent}</View>
  );

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {content}
        {footer}
      </KeyboardAvoidingView>

      <AdminTopBar
        variant={topBar ? "detail" : "main"}
        title={topBar?.title}
        onBack={topBar?.onBack}
        right={topBar?.right}
        showUtilityActions={topBar?.showUtilityActions ?? true}
        backdropOpacity={backdropOpacity}
      />
    </View>
  );
}

export function AdminPageHeader({
  title,
  subtitle,
  showBack = false,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={s.headerWrap}>
      {showBack ? (
        <View style={s.headerTopRow}>
          <View style={s.headerLeftTop}>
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
              <ChevronLeftIcon color={adminColors.deepPurple} size={16} />
              <Text style={s.backText}>Back</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={s.titleRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={adminType.pageTitle} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        </View>
        {right ? <View style={s.headerRight}>{right}</View> : null}
      </View>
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
          <Text style={[adminType.supporting, { marginTop: 1 }]} numberOfLines={2}>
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
  const cardBody = (
    <>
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
    </>
  );

  if (!onPress) {
    return <View style={[s.metricCard, accent && s.metricCardAccent]}>{cardBody}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ width: "48.3%" }, pressed && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={[s.metricCard, { width: "100%" }, accent && s.metricCardAccent]}>
        {cardBody}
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
    variant === "primary"
      ? adminColors.primaryForeground
      : variant === "destructive"
        ? adminColors.destructive
        : variant === "secondary" || variant === "outline"
          ? adminColors.primary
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
  placeholder = "Search...",
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[s.searchWrap, focused && s.inputFocused]}>
      <SearchOutlineIcon color={adminColors.mutedForeground} size={16} />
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
  if (["action_taken", "refunded", "featured", "approved", "ongoing"].includes(sNorm)) {
    return "info";
  }
  return "neutral";
}

const BADGE_STYLES: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  neutral: { bg: adminColors.muted, border: adminColors.border, text: adminColors.mutedForeground },
  primary: { bg: adminColors.secondary, border: "#DFD3F7", text: adminColors.primary },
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
      <Text style={[s.avatarText, { fontSize: Math.max(11, Math.round(size * 0.36)) }]}>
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
        borderWidth: 1,
        borderColor: "#E0D4F7",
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
  root: { flex: 1, backgroundColor: adminColors.background },
  scrollContent: {
    flexGrow: 1,
  },
  heroGradient: {
    paddingHorizontal: adminSpacing.pageX,
    paddingBottom: 12,
  },
  bodyContainer: {
    paddingHorizontal: adminSpacing.pageX,
    gap: 11,
  },
  headerWrap: { gap: 4 },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerLeftTop: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: adminColors.surface,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  backText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: adminColors.deepPurple,
  },
  subtitle: {
    ...adminType.supporting,
    fontSize: 12,
    lineHeight: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 4,
  },
  sectionLinkBtn: { paddingVertical: 2, paddingHorizontal: 2 },
  sectionLinkText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: adminColors.primary,
  },
  card: {
    backgroundColor: adminColors.surface,
    borderRadius: adminRadii.card,
    padding: adminSpacing.cardPadding,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 9,
    ...adminShadows.card,
  },
  cardTinted: {
    backgroundColor: "#F6F2FC",
    borderColor: "#DFD4F3",
  },
  cardMuted: {
    backgroundColor: adminColors.surface,
    borderColor: adminColors.border,
  },
  metricCard: {
    width: "48.3%",
    backgroundColor: adminColors.surface,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: adminColors.border,
    gap: 3,
    ...adminShadows.card,
  },
  metricCardAccent: {
    backgroundColor: adminColors.secondary,
    borderColor: "rgba(104, 69, 184, 0.22)",
  },
  metricValue: {
    fontFamily: adminFonts.heading,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: adminColors.foreground,
    fontVariant: ["tabular-nums"],
  },
  metricValueAccent: {
    color: adminColors.primary,
  },
  metricLabel: {
    fontFamily: adminFonts.medium,
    fontSize: 11,
    lineHeight: 14.5,
    fontWeight: "500",
    color: adminColors.mutedForeground,
  },
  metricHint: {
    fontFamily: adminFonts.semibold,
    fontSize: 10.5,
    color: adminColors.primary,
    fontWeight: "600",
    marginTop: 1,
  },
  btnBase: {
    minHeight: 42,
    borderRadius: adminRadii.button,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSm: {
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 6,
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
    backgroundColor: adminColors.surface,
    borderWidth: 1,
    borderColor: adminColors.borderStrong,
  },
  btnGhost: {
    backgroundColor: "transparent",
  },
  btnDestructive: {
    backgroundColor: adminColors.destructiveSoft,
    borderWidth: 1,
    borderColor: adminColors.destructiveBorder,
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
    fontFamily: adminFonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  btnTextSm: {
    fontSize: 12,
  },
  fieldWrap: { gap: 4 },
  input: {
    fontFamily: adminFonts.body,
    fontSize: 13,
    lineHeight: 17,
    color: adminColors.foreground,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    borderRadius: adminRadii.input,
    paddingHorizontal: 11,
    paddingVertical: 9,
    minHeight: 42,
  },
  inputMultiline: {
    minHeight: 78,
    paddingTop: 10,
  },
  inputFocused: {
    borderColor: adminColors.primary,
  },
  inputError: {
    borderColor: adminColors.destructive,
  },
  fieldError: {
    fontFamily: adminFonts.medium,
    fontSize: 11.5,
    color: adminColors.destructive,
    fontWeight: "500",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: adminColors.surface,
    borderWidth: 1,
    borderColor: adminColors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 42,
    ...adminShadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: adminFonts.body,
    fontSize: 12.5,
    color: adminColors.foreground,
    paddingVertical: 8,
  },
  clearBtn: {
    padding: 4,
    borderRadius: 999,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontFamily: adminFonts.semibold,
    fontSize: 10.5,
    lineHeight: 14,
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
    gap: 8,
    borderRadius: adminRadii.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bannerText: {
    flex: 1,
    fontFamily: adminFonts.medium,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
  },
  pressed: { opacity: 0.78 },
});
