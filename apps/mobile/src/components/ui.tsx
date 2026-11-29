import { router, usePathname } from "expo-router";
import { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NotificationBellButton } from "@/src/components/NotificationBellButton";
import { useSession } from "@/src/features/auth/SessionProvider";
import { colors } from "@/src/theme";

export function Screen({
  children,
  scroll = true,
  hideBell = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  hideBell?: boolean;
}) {
  const { profile } = useSession();
  const pathname = usePathname();
  const showUtilityBar =
    profile?.role === "traveller" && !hideBell && !pathname.includes("/notifications");

  const utilityBar = showUtilityBar ? (
    <View style={styles.topUtilityBar}>
      {router.canGoBack() ? (
        <Pressable onPress={() => router.back()} style={styles.backPill} hitSlop={8}>
          <Text style={styles.backPillText}>← Back</Text>
        </Pressable>
      ) : (
        <View />
      )}
      <NotificationBellButton />
    </View>
  ) : null;

  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={styles.content}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe}>
      {utilityBar}
      {body}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: string }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

export function ErrorText({ children }: { children: string | null }) {
  if (!children) return null;
  return <Text style={styles.error}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, ...input } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={styles.input} {...input} />
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy,
  tone = "primary",
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  tone?: "primary" | "ghost" | "danger";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={[styles.button, tone === "ghost" && styles.ghost, tone === "danger" && styles.danger]}
    >
      {busy ? <ActivityIndicator color={tone === "ghost" ? colors.purple : colors.white} /> : <Text style={[styles.buttonText, tone === "ghost" && styles.ghostText]}>{label}</Text>}
    </Pressable>
  );
}

export function Pill({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{label.replace(/_/g, " ")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topUtilityBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
  },
  backPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: "700", color: colors.ink },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 6, borderWidth: 1, borderColor: colors.line },
  field: { gap: 6 },
  label: { color: colors.ink, fontWeight: "600" },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink },
  button: { backgroundColor: colors.purple, borderRadius: 12, minHeight: 46, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  ghost: { backgroundColor: colors.purpleSoft },
  danger: { backgroundColor: colors.danger },
  buttonText: { color: colors.white, fontWeight: "700" },
  ghostText: { color: colors.purple },
  pill: { alignSelf: "flex-start", backgroundColor: colors.purpleSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: colors.purple, fontWeight: "700", fontSize: 12, textTransform: "capitalize" },
});
