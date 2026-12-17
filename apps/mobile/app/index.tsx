import { Redirect } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";
import { UserScreenLoader } from "@/src/features/home/UserLoader";

export default function Index() {
  const { session, profile, legalStatus, loading } = useSession();
  if (loading) {
    return <UserScreenLoader message="Checking your session…" />;
  }
  if (!session || !profile) return <Redirect href="/login" />;
  if (!profile.isActive) return <Redirect href="/login" />;
  if (profile.role === "admin") return <Redirect href="/admin/home" />;
  if (profile.role === "organiser") {
    if (legalStatus?.onboarding_required) return <Redirect href="/organiser/legal-consent" />;
    return <Redirect href="/organiser/home" />;
  }
  if (legalStatus?.onboarding_required) return <Redirect href="/user/legal-consent" />;
  if (!profile.profileComplete) return <Redirect href="/complete-profile" />;
  return <Redirect href="/user/home" />;
}
