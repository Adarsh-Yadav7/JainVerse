import { router, useLocalSearchParams } from "expo-router";
import { OrganiserPublicProfileView } from "@/src/components/OrganiserPublicProfileView";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function OrganiserPreviewPublicProfile() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile } = useSession();

  return (
    <OrganiserPublicProfileView
      organiserId={id ?? profile?.organiserId}
      previewMode
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace("/organiser/profile");
      }}
    />
  );
}

