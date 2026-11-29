import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BellIcon } from "@/src/components/Icons";
import { useSession } from "@/src/features/auth/SessionProvider";
import { colors } from "@/src/theme";

/**
 * Circular header notification bell backed by SessionProvider's synchronized
 * unread count, opening the Notifications screen.
 */
export function NotificationBellButton() {
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  const badgeText =
    unreadNotificationsCount > 99 ? "99+" : String(unreadNotificationsCount);

  return (
    <Pressable
      onPress={() => router.push("/user/notifications")}
      style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Open notifications${unreadNotificationsCount > 0 ? `, ${unreadNotificationsCount} unread` : ""}`}
    >
      <BellIcon color={colors.ink} size={20} />
      {unreadNotificationsCount > 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{badgeText}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.85,
  },
  countBadge: {
    position: "absolute",
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.purple,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 12,
  },
});
