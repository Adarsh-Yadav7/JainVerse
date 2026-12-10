import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Building2, Camera, ChevronRight, MapPin, X } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { GalleryViewerSkeleton } from "@/src/features/home/UserLoader";
import { resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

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
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [context, setContext] = useState<GalleryContext | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);

  useEffect(() => {
    if (!galleryId) {
      setLoading(false);
      return;
    }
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

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[
          s.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
        >
          <Text style={s.title}>
            {loading ? "Yatra Photos" : context ? context.yatraName : "Gallery Unavailable"}
          </Text>
          {context?.destinationName ? (
            <View style={s.destRow}>
              <MapPin size={13} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              <Text style={s.subtitle}>{context.destinationName}</Text>
            </View>
          ) : !loading && !context ? (
            <Text style={s.subtitle}>This Yatra photo gallery is not currently visible.</Text>
          ) : null}
        </LinearGradient>

        <View style={s.body}>
          {loading ? (
            <GalleryViewerSkeleton />
          ) : !context ? (
            <View style={s.emptyCard}>
              <View style={s.emptyIconBox}>
                <Camera size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.emptyTitle}>Gallery unavailable</Text>
              <Text style={s.emptySub}>
                This Yatra photo gallery could not be found or is no longer published.
              </Text>
            </View>
          ) : (
            <>
              <Pressable
                onPress={() =>
                  router.push({ pathname: "/user/organiser/[id]", params: { id: context.organiserId } })
                }
                style={({ pressed }) => [s.orgCard, pressed && { opacity: 0.92 }]}
              >
                <View style={s.orgTopRow}>
                  <View style={s.orgIconBox}>
                    <Building2 size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.orgLabel}>Organised by</Text>
                    <Text style={s.orgName}>{context.organiserName}</Text>
                  </View>
                  <ChevronRight size={17} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                </View>
                {context.caption ? <Text style={s.captionText}>{context.caption}</Text> : null}
              </Pressable>

              {photos.length === 0 ? (
                <View style={s.emptyCard}>
                  <View style={s.emptyIconBox}>
                    <Camera size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  </View>
                  <Text style={s.emptyTitle}>No photos yet</Text>
                  <Text style={s.emptySub}>No photos in this gallery yet.</Text>
                </View>
              ) : (
                photos.map((photo) => {
                  const uri = resolveVariantUrl(photo, "large");
                  return (
                    <Pressable
                      key={photo.id}
                      onPress={() => uri && setLightboxUri(uri)}
                      style={s.photoCard}
                    >
                      {uri ? (
                        <Image
                          source={{ uri }}
                          style={s.photoImg}
                          contentFit="cover"
                          transition={180}
                        />
                      ) : null}
                      {photo.caption ? <Text style={s.photoCaption}>{photo.caption}</Text> : null}
                    </Pressable>
                  );
                })
              )}
            </>
          )}
        </View>
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />

      <Modal
        visible={lightboxUri !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxUri(null)}
      >
        <View style={s.lightboxBackdrop}>
          <Pressable
            onPress={() => setLightboxUri(null)}
            style={[s.lightboxCloseBtn, { top: Math.max(insets.top, 16) + 8 }]}
            hitSlop={10}
          >
            <X size={20} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
          </Pressable>
          {lightboxUri ? (
            <Image source={{ uri: lightboxUri }} style={s.lightboxImage} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scrollContent: { flexGrow: 1 },
  heroHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 4,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  destRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
  },
  orgCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    gap: 9,
  },
  orgTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  orgIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  orgLabel: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  orgName: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  captionText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  photoCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
  },
  photoImg: {
    width: "100%",
    height: 240,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  photoCaption: {
    padding: 12,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  emptySub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 13, 28, 0.94)",
    justifyContent: "center",
    alignItems: "center",
  },
  lightboxCloseBtn: {
    position: "absolute",
    right: 18,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxImage: {
    width: "100%",
    height: "80%",
  },
});
