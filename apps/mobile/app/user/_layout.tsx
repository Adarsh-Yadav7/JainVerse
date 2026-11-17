import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useSession } from "@/src/features/auth/SessionProvider";
import { colors } from "@/src/theme";

export default function UserLayout() {
  const { profile, loading } = useSession();
  if (loading) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={colors.green} /></View>;
  if (!profile || profile.role !== "user") return <Redirect href="/" />;
  if (!profile.profileComplete) return <Redirect href="/complete-profile" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
