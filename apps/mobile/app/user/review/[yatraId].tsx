import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, ErrorText, Field, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";

export default function ReviewScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rating, setRating] = useState("5");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    try {
      await rpc("submit_review", { p_yatra_id: yatraId, p_rating: Number(rating), p_body: body });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the review.");
    }
  }

  return (
    <Screen>
      <Title>Review this yatra</Title>
      <Field label="Rating from 1 to 5" keyboardType="numeric" value={rating} onChangeText={setRating} />
      <Field label="Comments" value={body} onChangeText={setBody} multiline />
      <Button label="Submit review" onPress={() => void save()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
