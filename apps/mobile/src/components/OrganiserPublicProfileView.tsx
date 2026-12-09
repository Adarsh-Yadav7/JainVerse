import { formatPlaceDisplay } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Card, ErrorText, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { StorageImage } from "@/src/components/StorageImage";
import { YatraCard, type YatraCardData } from "@/src/components/YatraCard";
import { mediaUrl, resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Organiser = {
  id: string;
  organiser_name: string;
  description: string | null;
  logo_path: string | null;
  verification_status: string;
  instagram_url: string | null;
  website_url: string | null;
  public_city_id: string | null;
};

type GalleryPhoto = {
  id: string;
  gallery_id: string;
  storage_path: string | null;
  thumbnail_path: string | null;
  medium_path: string | null;
  caption: string | null;
};

type Gallery = {
  id: string;
  yatra_id: string;
  caption: string | null;
  published_at: string | null;
  yatra_name?: string;
  cover_thumb?: string | null;
  photos: GalleryPhoto[];
};

type Review = { id: string; rating: number; body: string | null; created_at: string };

type Props = {
  organiserId: string | null | undefined;
  previewMode?: boolean;
  onBack?: () => void;
};

export function OrganiserPublicProfileView({ organiserId, previewMode = false, onBack }: Props) {
  const [org, setOrg] = useState<Organiser | null>(null);
  const [cityLabel, setCityLabel] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [upcoming, setUpcoming] = useState<YatraCardData[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeGallery, setActiveGallery] = useState<Gallery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!organiserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const today = new Date().toISOString().slice(0, 10);
      const [orgRes, ratingVal, countVal, upcomingRes, galRes, revRes] = await Promise.all([
        supabase
          .from("organisers")
          .select(
            "id, organiser_name, description, logo_path, verification_status, instagram_url, website_url, public_city_id",
          )
          .eq("id", organiserId)
          .maybeSingle(),
        rpc<number>("organiser_rating", { p_organiser_id: organiserId }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: organiserId }).catch(() => 0),
        supabase
          .from("yatra_cards")
          .select("*")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .gte("departure_date", today)
          .order("departure_date")
          .limit(10),
        supabase
          .from("organiser_yatra_galleries")
          .select("id, yatra_id, caption, published_at")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(12),
        supabase
          .from("reviews")
          .select("id, rating, body, created_at")
          .eq("organiser_id", organiserId)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (orgRes.error) throw orgRes.error;
      const orgData = (orgRes.data as Organiser | null) ?? null;
      setOrg(orgData);
      setRating(Number(ratingVal ?? 0));
      setReviewCount(Number(countVal ?? 0));
      setUpcoming((upcomingRes.data ?? []) as YatraCardData[]);
      setReviews((revRes.data ?? []) as Review[]);

      if (orgData?.public_city_id) {
        const { data: city } = await supabase
          .from("cities")
          .select("name, state, country")
          .eq("id", orgData.public_city_id)
          .maybeSingle();
        if (city && (city as { name?: string }).name) {
          const c = city as { name: string; state?: string | null; country?: string | null };
          setCityLabel(
            c.state
              ? formatPlaceDisplay({ name: c.name, state: c.state, country: c.country || "India" })
              : c.name,
          );
        } else {
          setCityLabel(null);
        }
      } else {
        setCityLabel(null);
      }

      const rawGals = (galRes.data ?? []) as Omit<Gallery, "photos">[];
      if (rawGals.length > 0) {
        const galIds = rawGals.map((g) => g.id);
        const yatraIds = rawGals.map((g) => g.yatra_id);
        const [photosRes, yatrasRes] = await Promise.all([
          supabase
            .from("organiser_yatra_photos")
            .select("id, gallery_id, storage_path, thumbnail_path, medium_path, caption, sort_order")
            .in("gallery_id", galIds)
            .order("sort_order"),
          supabase.from("yatras").select("id, name").in("id", yatraIds),
        ]);
        const nameByYatra = new Map((yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]));
        const photosByGal = new Map<string, GalleryPhoto[]>();
        const firstPhotoByGal = new Map<string, string | null>();
        for (const row of photosRes.data ?? []) {
          const gid = row.gallery_id as string;
          const list = photosByGal.get(gid) ?? [];
          list.push({
            id: row.id as string,
            gallery_id: gid,
            storage_path: (row.storage_path as string | null) ?? null,
            thumbnail_path: (row.thumbnail_path as string | null) ?? null,
            medium_path: (row.medium_path as string | null) ?? null,
            caption: (row.caption as string | null) ?? null,
          });
          photosByGal.set(gid, list);

          if (!firstPhotoByGal.has(gid)) {
            firstPhotoByGal.set(
              gid,
              resolveVariantUrl(
                {
                  storage_path: row.storage_path as string | null,
                  thumbnail_path: row.thumbnail_path as string | null,
                  medium_path: row.medium_path as string | null,
                },
                "medium",
              ),
            );
          }
        }
        setGalleries(
          rawGals.map((g) => ({
            ...g,
            yatra_name: nameByYatra.get(g.yatra_id) ?? "Completed Yatra",
            cover_thumb: firstPhotoByGal.get(g.id) ?? null,
            photos: photosByGal.get(g.id) ?? [],
          })),
        );
      } else {
        setGalleries([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser profile.");
    } finally {
      setLoading(false);
    }
  }, [organiserId]);

  useEffect(() => {
    void load();
  }, [load]);

  function handleBack() {
    if (onBack) onBack();
    else router.back();
  }

  return (
    <Screen>
      {(previewMode || onBack) ? (
        <View style={styles.navBar}>
          <Pressable onPress={handleBack} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back to profile editor</Text>
          </Pressable>
          {previewMode ? <Pill label="Read-only preview" /> : null}
        </View>
      ) : null}

      {previewMode ? (
        <View style={styles.previewBanner}>
          <Text style={styles.previewBannerText}>
            This is how travellers see your public organiser profile. Editing is disabled in preview mode.
          </Text>
        </View>
      ) : null}

      <ErrorText>{error}</ErrorText>

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading organiser profile…</Muted>
        </Card>
      ) : !org ? (
        <Card>
          <Title>Organiser not found</Title>
          <Muted>This organiser profile is unavailable.</Muted>
        </Card>
      ) : (
        <>
          <View style={styles.topRow}>
            <StorageImage
              path={org.logo_path}
              style={styles.logo}
              contentFit="cover"
              fallback={
                <View style={[styles.logo, styles.logoFallback]}>
                  <Text style={styles.logoInitials}>{org.organiser_name.slice(0, 2).toUpperCase()}</Text>
                </View>
              }
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Title>{org.organiser_name}</Title>
              <View style={styles.badgesRow}>
                {org.verification_status === "verified" ? <Pill label="Verified Organiser" /> : null}
                {cityLabel ? <Muted>{cityLabel}</Muted> : null}
              </View>
              {reviewCount > 0 ? (
                <Muted>
                  ★ {rating.toFixed(1)} ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
                </Muted>
              ) : (
                <Muted>No published reviews yet</Muted>
              )}
            </View>
          </View>

          {org.description ? <Text style={styles.desc}>{org.description}</Text> : null}

          {org.instagram_url || org.website_url ? (
            <Card>
              {org.instagram_url ? (
                <Pressable onPress={() => void Linking.openURL(org.instagram_url!)}>
                  <Text style={styles.link}>Instagram: {org.instagram_url}</Text>
                </Pressable>
              ) : null}
              {org.website_url ? (
                <Pressable onPress={() => void Linking.openURL(org.website_url!)}>
                  <Text style={styles.link}>Website: {org.website_url}</Text>
                </Pressable>
              ) : null}
            </Card>
          ) : null}

          <Title>Upcoming Yatras</Title>
          {upcoming.length === 0 ? (
            <Muted>No upcoming Yatras listed right now.</Muted>
          ) : (
            upcoming.map((item) => (
              <YatraCard
                key={item.id}
                item={item}
                onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: item.id } })}
              />
            ))
          )}

          <Title>Yatra Photo Galleries</Title>
          {galleries.length === 0 ? (
            <Muted>No completed Yatra photo galleries published yet.</Muted>
          ) : (
            galleries.map((gal) => (
              <Pressable
                key={gal.id}
                onPress={() => {
                  if (previewMode) {
                    setActiveGallery(gal);
                  } else {
                    router.push({ pathname: "/user/gallery/[galleryId]", params: { galleryId: gal.id } });
                  }
                }}
              >
                <Card>
                  {gal.cover_thumb ? (
                    <Image source={{ uri: gal.cover_thumb }} style={styles.galThumb} contentFit="cover" />
                  ) : null}
                  <Text style={styles.galTitle}>{gal.yatra_name}</Text>
                  {gal.caption ? <Muted>{gal.caption}</Muted> : null}
                  <Text style={styles.galMeta}>
                    {gal.photos.length} {gal.photos.length === 1 ? "photo" : "photos"} · Tap to view
                  </Text>
                </Card>
              </Pressable>
            ))
          )}

          <Title>Reviews</Title>
          {reviews.length === 0 ? (
            <Muted>Reviews appear after travellers complete a Yatra with this organiser.</Muted>
          ) : (
            reviews.map((rev) => (
              <Card key={rev.id}>
                <Text style={styles.revRating}>★ {rev.rating}</Text>
                {rev.body ? <Muted>{rev.body}</Muted> : null}
              </Card>
            ))
          )}
        </>
      )}

      <Modal
        visible={Boolean(activeGallery)}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveGallery(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>{activeGallery?.yatra_name ?? "Yatra Photos"}</Text>
                {activeGallery?.caption ? <Muted>{activeGallery.caption}</Muted> : null}
              </View>
              <Pressable onPress={() => setActiveGallery(null)} hitSlop={8}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              {(activeGallery?.photos ?? []).map((photo) => {
                const uri = resolveVariantUrl(photo, "medium");
                if (!uri) return null;
                return (
                  <View key={photo.id} style={styles.modalPhotoWrap}>
                    <Image source={{ uri }} style={styles.modalPhoto} contentFit="cover" />
                    {photo.caption ? <Muted>{photo.caption}</Muted> : null}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  navBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  previewBanner: {
    backgroundColor: colors.purpleSoft,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  previewBannerText: { color: colors.purpleDark, fontSize: 12.5, fontWeight: "600", lineHeight: 18 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  logoFallback: { alignItems: "center", justifyContent: "center" },
  logoInitials: { fontSize: 20, fontWeight: "700", color: colors.purpleDark },
  badgesRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  desc: { fontSize: 14, lineHeight: 20, color: colors.ink },
  link: { color: colors.purple, fontWeight: "600", fontSize: 13 },
  galThumb: { height: 150, width: "100%", borderRadius: 12, marginBottom: 6 },
  galTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  galMeta: { fontSize: 12, fontWeight: "600", color: colors.purple },
  revRating: { fontSize: 14, fontWeight: "700", color: colors.gold },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: "85%",
    gap: 12,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  modalTitle: { fontSize: 16, fontWeight: "800", color: colors.ink },
  modalClose: { fontSize: 14, fontWeight: "700", color: colors.purple },
  modalPhotoWrap: { gap: 4 },
  modalPhoto: { width: "100%", height: 220, borderRadius: 12, backgroundColor: colors.bgSoft },
});

