import { Redirect, Stack, usePathname } from "expo-router";
import { useSession } from "@/src/features/auth/SessionProvider";

const ORGANISER_PUBLISHING_PREFIXES = [
  "/organiser/yatra/",
  "/organiser/gallery/",
];

export default function OrganiserLayout() {
  const { profile, legalStatus, loading } = useSession();
  const pathname = usePathname();
  if (loading) return null;
  if (!profile || profile.role !== "organiser") return <Redirect href="/" />;
  if (
    legalStatus?.onboarding_required &&
    ORGANISER_PUBLISHING_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return <Redirect href="/organiser/legal-consent" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
