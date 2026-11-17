import { Redirect, Stack } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function OrganiserLayout() {
  const { profile, loading } = useSession();
  if (loading) return null;
  if (!profile || profile.role !== "organiser") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
