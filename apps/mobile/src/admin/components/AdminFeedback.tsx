import { type ReactNode, useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRightIcon } from "@/src/admin/components/AdminIcons";
import { AdminButton, AdminCard, AdminStatusBadge, type BadgeTone } from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminType } from "@/src/admin/theme";

export function AdminListRow({
  leading,
  title,
  subtitle,
  meta,
  badgeLabel,
  badgeTone,
  onPress,
  trailing,
  showDivider = false,
}: {
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  meta?: string;
  badgeLabel?: string;
  badgeTone?: BadgeTone;
  onPress?: () => void;
  trailing?: ReactNode;
  showDivider?: boolean;
}) {
  const rowContent = (
    <View style={[s.listRow, showDivider && s.listRowDivider]}>
      {leading ? <View style={s.leading}>{leading}</View> : null}
      <View style={s.listBody}>
        <Text style={adminType.cardHeading} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={adminType.supporting} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text style={s.metaText} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={s.trailingWrap}>
        {badgeLabel ? <AdminStatusBadge label={badgeLabel} tone={badgeTone} /> : null}
        {trailing}
        {onPress && !trailing ? <ChevronRightIcon color={adminColors.mutedForeground} size={15} /> : null}
      </View>
    </View>
  );

  if (!onPress) return rowContent;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.72 }]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      {rowContent}
    </Pressable>
  );
}

export function AdminEmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <AdminCard variant="muted" style={s.stateCard}>
      {icon ? <View style={s.stateIcon}>{icon}</View> : null}
      <Text style={[adminType.cardHeading, s.centered]}>{title}</Text>
      <Text style={[adminType.supporting, s.centered]}>{message}</Text>
      {actionLabel && onAction ? (
        <AdminButton label={actionLabel} variant="outline" size="sm" onPress={onAction} />
      ) : null}
    </AdminCard>
  );
}

export function AdminErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <AdminCard style={[s.stateCard, { borderColor: adminColors.destructiveBorder }]}>
      <Text style={[adminType.cardHeading, { color: adminColors.destructive }]}>{title}</Text>
      <Text style={[adminType.supporting, s.centered]}>{message}</Text>
      {onRetry ? (
        <AdminButton label="Try again" variant="outline" size="sm" onPress={onRetry} />
      ) : null}
    </AdminCard>
  );
}

export function AdminSkeleton({
  rows = 3,
  grid = false,
}: {
  rows?: number;
  grid?: boolean;
}) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  if (grid) {
    return (
      <View style={s.skelGrid}>
        {Array.from({ length: rows }).map((_, i) => (
          <Animated.View key={i} style={[s.skelMetric, { opacity: pulse }]}>
            <View style={[s.skelBar, { width: "45%", height: 22 }]} />
            <View style={[s.skelBar, { width: "75%", height: 12 }]} />
          </Animated.View>
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View key={i} style={[s.skelCard, { opacity: pulse }]}>
          <View style={[s.skelBar, { width: "55%", height: 15 }]} />
          <View style={[s.skelBar, { width: "85%", height: 12 }]} />
          <View style={[s.skelBar, { width: "40%", height: 12 }]} />
        </Animated.View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  listRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: adminColors.border,
  },
  leading: { flexShrink: 0 },
  listBody: { flex: 1, minWidth: 0, gap: 2 },
  metaText: {
    fontFamily: adminFonts.body,
    fontSize: 11.5,
    color: adminColors.mutedForeground,
  },
  trailingWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  stateCard: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 20,
    gap: 8,
  },
  stateIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: adminColors.secondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  centered: { textAlign: "center" },
  skelGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  skelMetric: {
    width: "48.3%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.muted,
    padding: 14,
    gap: 8,
  },
  skelCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: adminColors.border,
    backgroundColor: adminColors.muted,
    padding: 16,
    gap: 10,
  },
  skelBar: {
    borderRadius: 6,
    backgroundColor: "#E4E0EB",
  },
});
