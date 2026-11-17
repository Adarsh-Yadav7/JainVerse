import { Redirect, Stack } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function AdminLayout() {
  const { profile, loading } = useSession();
  if (loading) return null;
  if (!profile || profile.role !== "admin") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
