import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Card, Muted, Pill, Screen, Title } from "@/src/components/ui";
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

type Gallery = {
  id: string;
  yatra_id: string;
  caption: string | null;
  published_at: string | null;
  yatra_name?: string;
  cover_thumb?: string | null;
};

type Review = { id: string; rating: number; body: string | null; created_at: string };

export default function OrganiserPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [org, setOrg] = useState<Organiser | null>(null);
  const [cityName, setCityName] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [upcoming, setUpcoming] = useState<YatraCardData[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      setLoading(true);
      const today = new Date().toISOString().slice(0, 10);
      const [orgRes, ratingVal, countVal, upcomingRes, galRes, revRes] = await Promise.all([
        supabase
          .from("organisers")
          .select("id, organiser_name, description, logo_path, verification_status, instagram_url, website_url, public_city_id")
          .eq("id", id)
          .maybeSingle(),
        rpc<number>("organiser_rating", { p_organiser_id: id }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: id }).catch(() => 0),
        supabase
          .from("yatra_cards")
          .select("*")
          .eq("organiser_id", id)
          .eq("status", "published")
          .gte("departure_date", today)
          .order("departure_date")
          .limit(10),
        supabase
          .from("organiser_yatra_galleries")
          .select("id, yatra_id, caption, published_at")
          .eq("organiser_id", id)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(12),
        supabase
          .from("reviews")
          .select("id, rating, body, created_at")
          .eq("organiser_id", id)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const orgData = (orgRes.data as Organiser | null) ?? null;
      setOrg(orgData);
      setRating(Number(ratingVal ?? 0));
      setReviewCount(Number(countVal ?? 0));
      setUpcoming((upcomingRes.data ?? []) as YatraCardData[]);
      setReviews((revRes.data ?? []) as Review[]);

      if (orgData?.public_city_id) {
        const { data: city } = await supabase
          .from("cities")
          .select("name")
          .eq("id", orgData.public_city_id)
          .maybeSingle();
        setCityName((city as { name?: string } | null)?.name ?? null);
      }

      const rawGals = (galRes.data ?? []) as Gallery[];
      if (rawGals.length > 0) {
        const galIds = rawGals.map((g) => g.id);
        const yatraIds = rawGals.map((g) => g.yatra_id);
        const [photosRes, yatrasRes] = await Promise.all([
          supabase
            .from("organiser_yatra_photos")
            .select("gallery_id, storage_path, thumbnail_path, medium_path, sort_order")
            .in("gallery_id", galIds)
            .order("sort_order"),
          supabase.from("yatras").select("id, name").in("id", yatraIds),
        ]);
        const nameByYatra = new Map((yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]));
        const firstPhotoByGal = new Map<string, string | null>();
        for (const p of photosRes.data ?? []) {
          const gid = p.gallery_id as string;
          if (!firstPhotoByGal.has(gid)) {
            firstPhotoByGal.set(
              gid,
              resolveVariantUrl(
                {
                  storage_path: p.storage_path as string | null,
                  thumbnail_path: p.thumbnail_path as string | null,
                  medium_path: p.medium_path as string | null,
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
          })),
        );
      } else {
        setGalleries([]);
      }
      setLoading(false);
    })();
  }, [id]);

  if (loading) {
    return (
      <Screen>
        <Title>Organiser</Title>
        <Muted>Loading organiser profile…</Muted>
      </Screen>
    );
  }

  if (!org) {
    return (
      <Screen>
        <Title>Organiser not found</Title>
        <Muted>This organiser profile is unavailable.</Muted>
      </Screen>
    );
  }

  return (
    <Screen>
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
            {cityName ? <Muted>{cityName}</Muted> : null}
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
            onPress={() => router.push({ pathname: "/user/gallery/[galleryId]", params: { galleryId: gal.id } })}
          >
            <Card>
              {gal.cover_thumb ? (
                <Image source={{ uri: gal.cover_thumb }} style={styles.galThumb} contentFit="cover" />
              ) : null}
              <Text style={styles.galTitle}>{gal.yatra_name}</Text>
              {gal.caption ? <Muted>{gal.caption}</Muted> : null}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  revRating: { fontSize: 14, fontWeight: "700", color: colors.gold },
});
