import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Complaint = { id: string; body: string; status: string; target_type: string; created_at: string };
type Review = { id: string; rating: number; body: string | null; status: string; created_at: string };

export default function ComplaintsScreen() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [resolution, setResolution] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [complaintRes, reviewRes] = await Promise.all([
        supabase
          .from("complaints")
          .select("id, body, status, target_type, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("reviews")
          .select("id, rating, body, status, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      if (complaintRes.error) throw complaintRes.error;
      if (reviewRes.error) throw reviewRes.error;
      setComplaints((complaintRes.data ?? []) as Complaint[]);
      setReviews((reviewRes.data ?? []) as Review[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load moderation queue.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolve(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await rpc("resolve_complaint", { p_id: id, p_resolution: resolution.trim() });
      setMessage("Complaint marked resolved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve complaint.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmRemoveReview(review: Review) {
    Alert.alert("Remove review?", "This permanently removes the selected review.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void removeReview(review.id) },
    ]);
  }

  async function removeReview(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_remove_review", { p_review_id: id });
      setMessage("Review removed.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove review.");
    } finally {
      setBusyId(null);
    }
  }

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

        <Title>Reviews & complaints</Title>
        <Field label="Resolution note (used when resolving)" value={resolution} onChangeText={setResolution} />

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && complaints.length === 0 && reviews.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading moderation items…</Muted>
          </Card>
        ) : (
          <>
            <Text style={styles.sectionTitle}>Complaints ({complaints.length})</Text>
            {complaints.length === 0 ? (
              <Card>
                <Muted>No complaints submitted.</Muted>
              </Card>
            ) : (
              complaints.map((item) => (
                <Card key={item.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>{item.target_type}</Text>
                    <Pill label={item.status} />
                  </View>
                  <Muted>{item.body}</Muted>
                  {item.status === "open" ? (
                    <Button
                      label="Resolve"
                      tone="ghost"
                      busy={busyId === item.id}
                      onPress={() => void resolve(item.id)}
                    />
                  ) : null}
                </Card>
              ))
            )}

            <Text style={styles.sectionTitle}>Reviews ({reviews.length})</Text>
            {reviews.length === 0 ? (
              <Card>
                <Muted>No reviews posted yet.</Muted>
              </Card>
            ) : (
              reviews.map((review) => (
                <Card key={review.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>{review.rating} ★</Text>
                    <Pill label={review.status} />
                  </View>
                  <Muted>{review.body || "No written review"}</Muted>
                  <Button
                    label="Remove review"
                    tone="danger"
                    busy={busyId === review.id}
                    onPress={() => confirmRemoveReview(review)}
                  />
                </Card>
              ))
            )}
          </>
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
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, marginTop: 4 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, textTransform: "capitalize" },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
