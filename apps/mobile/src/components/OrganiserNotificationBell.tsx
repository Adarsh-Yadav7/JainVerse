import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BellIcon } from "@/src/components/Icons";
import { useUnreadNotificationCount } from "@/src/features/notifications/useUnreadNotificationCount";
import { colors } from "@/src/theme";

export function OrganiserNotificationBell() {
  const unreadCount = useUnreadNotificationCount();

  return (
    <Pressable
      onPress={() => router.push("/organiser/alerts")}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={
        unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
      }
    >
      <BellIcon color={colors.purpleDark} size={20} />
      {unreadCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.78,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.danger,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: "800",
  },
});

