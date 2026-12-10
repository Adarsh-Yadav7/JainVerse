import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRightIcon } from "@/src/admin/components/AdminIcons";
export { AdminSkeleton, type AdminSkeletonVariant } from "@/src/admin/components/AdminLoader";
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
      <Text style={[s.emptyTitle, s.centered]}>{title}</Text>
      <Text style={[adminType.supporting, s.centered]}>{message}</Text>
      {actionLabel && onAction ? (
        <AdminButton label={actionLabel} variant="secondary" size="sm" onPress={onAction} />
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
      <Text style={[s.emptyTitle, { color: adminColors.destructive }]}>{title}</Text>
      <Text style={[adminType.supporting, s.centered]}>{message}</Text>
      {onRetry ? (
        <AdminButton label="Try again" variant="secondary" size="sm" onPress={onRetry} />
      ) : null}
    </AdminCard>
  );
}

const s = StyleSheet.create({
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 10,
  },
  listRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: adminColors.border,
  },
  leading: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  listBody: { flex: 1, minWidth: 0, gap: 2 },
  metaText: {
    fontFamily: adminFonts.body,
    fontSize: 11,
    color: adminColors.mutedForeground,
  },
  trailingWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 0,
  },
  stateCard: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 18,
    gap: 8,
  },
  stateIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: adminColors.secondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: adminFonts.semibold,
    fontSize: 14,
    color: adminColors.foreground,
  },
  centered: { textAlign: "center" },
});
