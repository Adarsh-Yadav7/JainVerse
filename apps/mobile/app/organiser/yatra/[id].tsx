import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { YatraDataRetentionCard } from "@/src/components/YatraDataRetentionCard";
import { Button, Card, ErrorText, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type YatraDetail = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
  package_price: number;
  completed_at: string | null;
  data_deletion_at: string | null;
  temp_data_deleted_at: string | null;
};

export default function OrganiserYatraScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [yatra, setYatra] = useState<YatraDetail | null>(null);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [galleryStatus, setGalleryStatus] = useState<string | null>(null);
  const [photoCount, setPhotoCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: yData, error: yErr }, { data: cardData }, { data: galData }, { count: pCount }] =
        await Promise.all([
          supabase
            .from("yatras")
            .select(
              "id, name, status, departure_date, return_date, total_seats, package_price, completed_at, data_deletion_at, temp_data_deleted_at",
            )
            .eq("id", id)
            .maybeSingle(),
          supabase.from("yatra_cards").select("confirmed_count").eq("id", id).maybeSingle(),
          supabase.from("organiser_yatra_galleries").select("status").eq("yatra_id", id).maybeSingle(),
          supabase.from("organiser_yatra_photos").select("id", { count: "exact", head: true }).eq("yatra_id", id),
        ]);
      if (yErr) throw yErr;
      setYatra((yData as YatraDetail | null) ?? null);
      setConfirmedCount(Number((cardData as { confirmed_count?: number } | null)?.confirmed_count ?? 0));
      setGalleryStatus((galData as { status?: string } | null)?.status ?? null);
      setPhotoCount(pCount ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Yatra.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function lifecycle(next: "registration_closed" | "cancelled" | "completed" | "draft") {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("set_yatra_lifecycle", { p_yatra_id: id, p_status: next });
      await load();
      setMessage(`Yatra marked ${next.replace(/_/g, " ")}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  function confirmLifecycle(next: "registration_closed" | "cancelled" | "completed", label: string, detail: string) {
    Alert.alert(label, detail, [
      { text: "Keep as is", style: "cancel" },
      { text: "Confirm", style: next === "cancelled" ? "destructive" : "default", onPress: () => void lifecycle(next) },
    ]);
  }

  const isCompleted = yatra?.status === "completed";

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        {yatra ? <Pill label={yatra.status} /> : null}
      </View>

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading Yatra…</Muted>
        </Card>
      ) : !yatra ? (
        <Card>
          <Muted>Yatra not found.</Muted>
        </Card>
      ) : (
        <>
          <Title>{yatra.name}</Title>
          <Card>
            <Muted>
              {yatra.departure_date} → {yatra.return_date}
            </Muted>
            <Text style={styles.metaStrong}>
              {confirmedCount}/{yatra.total_seats} confirmed · ₹{Number(yatra.package_price).toLocaleString("en-IN")}
            </Text>
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Manage</Text>
            <Button
              label="Edit Yatra & itinerary"
              onPress={() => router.push({ pathname: "/organiser/yatra/edit", params: { id } })}
            />
            <Button
              label="Interested users"
              tone="ghost"
              onPress={() => router.push({ pathname: "/organiser/interests/[yatraId]", params: { yatraId: id } })}
            />
            <Button
              label="Payments"
              tone="ghost"
              onPress={() => router.push({ pathname: "/organiser/payments/[yatraId]", params: { yatraId: id } })}
            />
            <Button
              label="Confirmed participants & group"
              tone="ghost"
              onPress={() => router.push({ pathname: "/organiser/participants/[yatraId]", params: { yatraId: id } })}
            />
            <Button
              label={
                isCompleted
                  ? `Post-Yatra photos (${photoCount}/10 · ${galleryStatus ?? "draft"})`
                  : "Post-Yatra photos (unlocks after completion)"
              }
              tone={isCompleted ? "primary" : "ghost"}
              onPress={() => router.push({ pathname: "/organiser/gallery/[yatraId]", params: { yatraId: id } })}
            />
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Lifecycle actions</Text>
            {yatra.status === "published" ? (
              <Button
                label="Close registration"
                tone="ghost"
                busy={busy}
                onPress={() =>
                  confirmLifecycle(
                    "registration_closed",
                    "Close registration?",
                    "New travellers will not be able to submit interest requests.",
                  )
                }
              />
            ) : null}
            {yatra.status !== "completed" && yatra.status !== "cancelled" ? (
              <Button
                label="Mark completed"
                tone="ghost"
                busy={busy}
                onPress={() =>
                  confirmLifecycle(
                    "completed",
                    "Mark Yatra completed?",
                    "Once completed, eligible travellers can review and you can upload up to 10 post-Yatra photos.",
                  )
                }
              />
            ) : null}
            {yatra.status !== "cancelled" && yatra.status !== "completed" ? (
              <Button
                label="Cancel yatra"
                tone="danger"
                busy={busy}
                onPress={() =>
                  confirmLifecycle(
                    "cancelled",
                    "Cancel this Yatra?",
                    "Confirmed participants will be notified and refunds may be required.",
                  )
                }
              />
            ) : null}
            <Button
              label="View public page"
              tone="ghost"
              onPress={() => router.push({ pathname: "/yatra/[id]", params: { id } })}
            />
          </Card>

          <YatraDataRetentionCard yatra={yatra} />
        </>
      )}

      {message ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{message}</Text>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  metaStrong: { fontSize: 15, fontWeight: "700", color: colors.ink },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, marginBottom: 4 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
