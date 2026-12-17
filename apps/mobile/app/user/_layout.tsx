import { Redirect, Stack, usePathname } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";
import { UserScreenLoader } from "@/src/features/home/UserLoader";

const CONSENT_EXEMPT_PREFIXES = [
  "/user/legal-consent",
  "/user/legal-policies",
  "/user/support",
];

export default function UserLayout() {
  const { profile, legalStatus, loading } = useSession();
  const pathname = usePathname();
  if (loading) return <UserScreenLoader />;
  if (!profile || profile.role !== "traveller") return <Redirect href="/" />;
  if (
    legalStatus?.onboarding_required &&
    !CONSENT_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return <Redirect href="/user/legal-consent" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
