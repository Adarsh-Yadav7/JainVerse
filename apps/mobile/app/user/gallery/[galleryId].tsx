import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Card, Muted, Screen, Title } from "@/src/components/ui";
import { GalleryViewerSkeleton } from "@/src/features/home/UserLoader";
import { resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type PhotoItem = {
  id: string;
  storage_path: string;
  thumbnail_path: string | null;
  medium_path: string | null;
  large_path: string | null;
  caption: string | null;
};

type GalleryContext = {
  yatraId: string;
  yatraName: string;
  destinationName: string;
  organiserId: string;
  organiserName: string;
  caption: string | null;
};

/**
 * Read-only Yatra photo gallery viewer (strictly non-social: no likes, comments,
 * shares, or counts).
 */
export default function GalleryViewerScreen() {
  const { galleryId } = useLocalSearchParams<{ galleryId: string }>();
  const [context, setContext] = useState<GalleryContext | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!galleryId) return;
    void (async () => {
      setLoading(true);
      const { data: gal } = await supabase
        .from("organiser_yatra_galleries")
        .select("id, yatra_id, organiser_id, caption")
        .eq("id", galleryId)
        .maybeSingle();

      if (gal) {
        const [yatraRes, orgRes, photosRes] = await Promise.all([
          supabase.from("yatra_cards").select("id, name, destination_name").eq("id", gal.yatra_id).maybeSingle(),
          supabase.from("organisers").select("id, organiser_name").eq("id", gal.organiser_id).maybeSingle(),
          supabase
            .from("organiser_yatra_photos")
            .select("id, storage_path, thumbnail_path, medium_path, large_path, caption")
            .eq("gallery_id", galleryId)
            .order("sort_order")
            .limit(10),
        ]);
        setContext({
          yatraId: gal.yatra_id as string,
          yatraName: (yatraRes.data?.name as string | undefined) ?? "Completed Yatra",
          destinationName: (yatraRes.data?.destination_name as string | undefined) ?? "",
          organiserId: gal.organiser_id as string,
          organiserName: (orgRes.data?.organiser_name as string | undefined) ?? "Organiser",
          caption: (gal.caption as string | null) ?? null,
        });
        setPhotos((photosRes.data ?? []) as PhotoItem[]);
      }
      setLoading(false);
    })();
  }, [galleryId]);

  if (loading) {
    return (
      <Screen>
        <Title>Yatra Photos</Title>
        <GalleryViewerSkeleton />
      </Screen>
    );
  }

  if (!context) {
    return (
      <Screen>
        <Title>Gallery unavailable</Title>
        <Muted>This Yatra photo gallery is not currently visible.</Muted>
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{context.yatraName}</Title>
      {context.destinationName ? <Muted>{context.destinationName}</Muted> : null}
      <Pressable
        onPress={() => router.push({ pathname: "/user/organiser/[id]", params: { id: context.organiserId } })}
      >
        <Card>
          <Text style={styles.orgLink}>Organised by {context.organiserName} →</Text>
          {context.caption ? <Muted>{context.caption}</Muted> : null}
        </Card>
      </Pressable>

      {photos.length === 0 ? (
        <Muted>No photos in this gallery yet.</Muted>
      ) : (
        photos.map((photo) => {
          const uri = resolveVariantUrl(photo, "large");
          return (
            <View key={photo.id} style={styles.photoCard}>
              {uri ? <Image source={{ uri }} style={styles.photoImg} contentFit="cover" /> : null}
              {photo.caption ? <Text style={styles.photoCaption}>{photo.caption}</Text> : null}
            </View>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  orgLink: { fontSize: 14, fontWeight: "700", color: colors.purple },
  photoCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  photoImg: { width: "100%", height: 240, backgroundColor: colors.purpleSoft },
  photoCaption: { padding: 12, fontSize: 13, color: colors.ink },
});
