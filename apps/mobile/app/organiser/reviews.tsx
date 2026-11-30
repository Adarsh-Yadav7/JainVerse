import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, ErrorText, Muted, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type ReviewItem = {
  id: string;
  yatra_id: string;
  rating: number;
  body: string | null;
  created_at: string;
  yatra_name?: string;
};

export default function OrganiserReviewsScreen() {
  const { profile } = useSession();
  const [rating, setRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile?.organiserId) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [avg, count, revRes] = await Promise.all([
        rpc<number>("organiser_rating", { p_organiser_id: profile.organiserId }).catch(() => 0),
        rpc<number>("organiser_review_count", { p_organiser_id: profile.organiserId }).catch(() => 0),
        supabase
          .from("reviews")
          .select("id, yatra_id, rating, body, created_at")
          .eq("organiser_id", profile.organiserId)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      if (revRes.error) throw revRes.error;
      const list = (revRes.data ?? []) as ReviewItem[];
      const yatraIds = Array.from(new Set(list.map((r) => r.yatra_id)));
      const yatraNames = new Map<string, string>();
      if (yatraIds.length > 0) {
        const { data: yatras } = await supabase.from("yatras").select("id, name").in("id", yatraIds);
        for (const y of yatras ?? []) {
          yatraNames.set(y.id as string, y.name as string);
        }
      }
      setRating(Number(avg ?? 0));
      setReviewCount(Number(count ?? 0));
      setReviews(list.map((r) => ({ ...r, yatra_name: yatraNames.get(r.yatra_id) ?? "Yatra" })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reviews.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile?.organiserId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>

        <Title>Reviews & ratings</Title>
        <Card>
          <Text style={styles.summaryScore}>
            {reviewCount > 0 ? `${rating.toFixed(1)} ★` : "No ratings yet"}
          </Text>
          <Muted>
            {reviewCount} verified {reviewCount === 1 ? "review" : "reviews"} from travellers who completed your Yatras.
          </Muted>
        </Card>

        <ErrorText>{error}</ErrorText>

        {loading && reviews.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading reviews…</Muted>
          </Card>
        ) : reviews.length === 0 ? (
          <Card>
            <Muted>Travellers can leave a 1–5 star review once a Yatra is marked completed.</Muted>
          </Card>
        ) : (
          reviews.map((item) => (
            <Card key={item.id}>
              <View style={styles.cardTop}>
                <Text style={styles.stars}>{"★".repeat(item.rating)} ({item.rating}/5)</Text>
                <Text style={styles.date}>{item.created_at.slice(0, 10)}</Text>
              </View>
              <Text style={styles.yatraName}>{item.yatra_name}</Text>
              <Muted>{item.body || "No written comment."}</Muted>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  summaryScore: { fontSize: 28, fontWeight: "700", color: colors.purpleDark },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stars: { fontSize: 15, fontWeight: "700", color: colors.gold },
  date: { fontSize: 12, color: colors.muted },
  yatraName: { fontSize: 14, fontWeight: "700", color: colors.ink },
});

