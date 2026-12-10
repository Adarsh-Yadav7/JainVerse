import { Redirect, Stack } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";
import { UserScreenLoader } from "@/src/features/home/UserLoader";

export default function UserLayout() {
  const { profile, loading } = useSession();
  if (loading) return <UserScreenLoader />;
  if (!profile || profile.role !== "traveller") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
