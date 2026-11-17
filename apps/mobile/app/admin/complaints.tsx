import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, Card, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Complaint = { id: string; body: string; status: string; target_type: string };
type Review = { id: string; rating: number; body: string | null };

export default function ComplaintsScreen() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [resolution, setResolution] = useState("");

  async function load() {
    const [complaintRes, reviewRes] = await Promise.all([
      supabase.from("complaints").select("id, body, status, target_type").order("created_at", { ascending: false }),
      supabase.from("reviews").select("id, rating, body").order("created_at", { ascending: false }).limit(50),
    ]);
    setComplaints((complaintRes.data ?? []) as Complaint[]);
    setReviews((reviewRes.data ?? []) as Review[]);
  }

  useEffect(() => { void load(); }, []);

  return (
    <Screen>
      <Title>Reviews and complaints</Title>
      <Field label="Resolution note" value={resolution} onChangeText={setResolution} />
      {complaints.map((item) => (
        <Card key={item.id}>
          <Text style={{ color: colors.ink }}>{item.target_type} · {item.status}</Text>
          <Muted>{item.body}</Muted>
          {item.status === "open" ? <Button label="Resolve" tone="ghost" onPress={() => void rpc("resolve_complaint", { p_id: item.id, p_resolution: resolution }).then(load)} /> : null}
        </Card>
      ))}
      <Title>Reviews</Title>
      {reviews.map((review) => (
        <Card key={review.id}>
          <Muted>{review.rating}★ {review.body}</Muted>
          <Button label="Remove" tone="danger" onPress={() => void rpc("admin_remove_review", { p_review_id: review.id }).then(load)} />
        </Card>
      ))}
    </Screen>
  );
}
