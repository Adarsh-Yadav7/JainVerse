import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useSession } from "@/src/features/auth/SessionProvider";
import { colors } from "@/src/theme";

export default function Index() {
  const { session, profile, loading } = useSession();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.green} />
      </View>
    );
  }
  if (!session || !profile) return <Redirect href="/login" />;
  if (!profile.isActive) return <Redirect href="/login" />;
  if (profile.role === "admin") return <Redirect href="/admin/home" />;
  if (profile.role === "organiser") return <Redirect href="/organiser/home" />;
  if (!profile.profileComplete) return <Redirect href="/complete-profile" />;
  return <Redirect href="/user/home" />;
}
