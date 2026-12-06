import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { APPROVAL_COPY } from "@jain-yatra/shared";
import { Button, Card, ErrorText, Muted, Screen, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { useSession } from "@/src/features/auth/SessionProvider";
import { colors } from "@/src/theme";

type Yatra = Record<string, string | number | null> & { id: string; name: string };
type Review = { id: string; rating: number; body: string | null };

function YatraMediaImage({
  path,
  height,
  borderRadius,
  fallbackLabel,
}: {
  path: string | null | undefined;
  height: number;
  borderRadius: number;
  fallbackLabel?: string;
}) {
  const [uri, setUri] = useState<string | null>(() => mediaUrl(path));
  const [triedSigned, setTriedSigned] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUri(mediaUrl(path));
    setTriedSigned(false);
    setFailed(false);
  }, [path]);

  async function handleError() {
    if (!triedSigned && path) {
      setTriedSigned(true);
      const { data } = await supabase.storage.from("yatra-media").createSignedUrl(path, 3600);
      if (data?.signedUrl) {
        setUri(data.signedUrl);
        return;
      }
    }
    setFailed(true);
  }

  if (!path) return null;
  if (failed || !uri) {
    if (!fallbackLabel) return null;
    return (
      <View
        style={{
          width: "100%",
          height,
          borderRadius,
          backgroundColor: colors.purpleSoft,
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 15, textAlign: "center" }}>
          {fallbackLabel}
        </Text>
        <Muted>Cover photo unavailable</Muted>
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={{ width: "100%", height, borderRadius, backgroundColor: colors.purpleSoft }}
      contentFit="cover"
      cachePolicy="memory-disk"
      onError={() => void handleError()}
    />
  );
}

export default function YatraDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useSession();
  const [yatra, setYatra] = useState<Yatra | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [interestId, setInterestId] = useState<string | null>(null);
  const [interestStatus, setInterestStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("yatra_cards").select("*").eq("id", id).maybeSingle();
    setYatra((data as Yatra | null) ?? null);
    const { data: gallery } = await supabase.from("yatra_images").select("storage_path").eq("yatra_id", id).order("sort_order");
    setImages((gallery ?? []).map((row) => row.storage_path as string));
    const { data: reviewRows } = await supabase.from("reviews").select("id, rating, body").eq("yatra_id", id).order("created_at", { ascending: false });
    setReviews((reviewRows ?? []) as Review[]);
    if (profile) {
      const { data: mine } = await supabase.from("interest_requests").select("id, status").eq("yatra_id", id).eq("user_id", profile.userId).in("status", ["submitted", "approved", "waitlisted", "confirmed"]).maybeSingle();
      setInterestId((mine?.id as string | undefined) ?? null);
      setInterestStatus((mine?.status as string | undefined) ?? null);
    }
  }, [id, profile]);

  useEffect(() => {
    void load();
    if (!id) return;
    const channel = supabase
      .channel(`yatra-detail-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings", filter: `yatra_id=eq.${id}` },
        () => {
          void load();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "yatras", filter: `id=eq.${id}` },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, load]);

  async function interested() {
    setBusy(true);
    setError(null);
    setNeedsProfile(false);
    try {
      if (!profile?.profileComplete) {
        setNeedsProfile(true);
        setError("Please complete your profile (including photo and occupation) before expressing interest.");
        return;
      }
      if (!acceptedTerms) {
        setError("Please confirm that you have read the cancellation policy and approval terms.");
        return;
      }
      const created = await rpc<string>("submit_interest", { p_yatra_id: id });
      setInterestId(created);
      setInterestStatus("submitted");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send your request.";
      if (msg.toLowerCase().includes("complete your profile") || msg.includes("PROFILE_INCOMPLETE")) {
        setNeedsProfile(true);
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  if (!yatra) return <Screen><Title>Yatra</Title><Muted>Loading…</Muted></Screen>;

  return (
    <Screen>
      <YatraMediaImage
        path={yatra.cover_path as string | null}
        height={200}
        borderRadius={16}
        fallbackLabel={String(yatra.destination_name ?? yatra.name)}
      />
      <Title>{yatra.name}</Title>
      <Muted>{String(yatra.starting_city_name)} → {String(yatra.destination_name)}</Muted>
      <Muted>{String(yatra.departure_date)} to {String(yatra.return_date)} · ₹{Number(yatra.package_price).toLocaleString("en-IN")}</Muted>
      <Muted>{yatra.confirmed_count}/{yatra.total_seats} confirmed · {yatra.seats_remaining} seats left</Muted>
      {yatra.min_age || yatra.max_age ? <Muted>Age guidance: {yatra.min_age ?? "any"} to {yatra.max_age ?? "any"}. The organiser still decides.</Muted> : null}
      <Text style={{ color: colors.ink }}>{yatra.description}</Text>
      <Card>
        <Text style={{ fontWeight: "700", color: colors.ink }}>Itinerary</Text>
        <Muted>{String(yatra.itinerary_text || "The organiser has not added a day-wise plan yet.")}</Muted>
      </Card>
      <Card>
        <Text style={{ fontWeight: "700" }}>Travel, stay, and food</Text>
        <Muted>Transport: {String(yatra.transportation || "—")}</Muted>
        <Muted>Stay: {String(yatra.accommodation || "—")}</Muted>
        <Muted>Food: {String(yatra.food || "—")}</Muted>
        <Muted>Included: {String(yatra.inclusions || "—")}</Muted>
        <Muted>Not included: {String(yatra.exclusions || "—")}</Muted>
      </Card>
      {images.map((path) => (
        <YatraMediaImage key={path} path={path} height={160} borderRadius={12} />
      ))}
      <Pressable
        onPress={() =>
          yatra.organiser_id &&
          router.push({ pathname: "/user/organiser/[id]", params: { id: String(yatra.organiser_id) } })
        }
      >
        <Card>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{String(yatra.organiser_name)}</Text>
          <Muted>{String(yatra.organiser_description || "")} · {Number(yatra.organiser_rating ?? 0).toFixed(1)}★ · {String(yatra.verification_status)}</Muted>
          <Text style={{ color: colors.purple, fontWeight: "600", fontSize: 13 }}>View organiser profile →</Text>
        </Card>
      </Pressable>
      <Card>
        <Text style={{ fontWeight: "700" }}>Cancellation</Text>
        <Muted>{String(yatra.terms || "The organiser’s refund policy applies.")}</Muted>
      </Card>
      <Title>Reviews</Title>
      {reviews.length === 0 ? <Muted>Reviews open after the yatra is completed.</Muted> : reviews.map((review) => (
        <Card key={review.id}><Muted>{review.rating}★ {review.body}</Muted></Card>
      ))}
      {interestStatus ? <Muted>Your request is {interestStatus.replace(/_/g, " ")}.</Muted> : null}
      {interestStatus === "approved" ? <Muted>{APPROVAL_COPY}</Muted> : null}
      {!interestStatus && yatra.status === "published" && Number(yatra.seats_remaining ?? 0) > 0 ? (
        <>
          <Pressable
            onPress={() => setAcceptedTerms((prev) => !prev)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: acceptedTerms ? colors.purple : colors.line,
              backgroundColor: acceptedTerms ? colors.purpleSoft : colors.bgSoft,
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: colors.purple,
                backgroundColor: acceptedTerms ? colors.purple : colors.white,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {acceptedTerms ? <Text style={{ color: colors.white, fontSize: 12, fontWeight: "700" }}>✓</Text> : null}
            </View>
            <Text style={{ flex: 1, fontSize: 13, color: colors.ink }}>
              I accept the Yatra cancellation policy and understand organiser approval does not reserve a seat.
            </Text>
          </Pressable>
          <Button label="I'm interested" busy={busy} onPress={() => void interested()} />
        </>
      ) : null}
      {!interestStatus && (yatra.status !== "published" || Number(yatra.seats_remaining ?? 0) <= 0) ? (
        <Muted>Registration is closed or seats are sold out for this Yatra.</Muted>
      ) : null}
      {interestStatus === "approved" && interestId ? <Button label="Pay and confirm seat" onPress={() => router.push({ pathname: "/user/pay/[interestId]", params: { interestId } })} /> : null}
      {interestStatus === "confirmed" ? <Button label="Open trip chat" tone="ghost" onPress={() => router.push("/user/chats")} /> : null}
      {yatra.status === "completed" ? <Button label="Write a review" tone="ghost" onPress={() => router.push({ pathname: "/user/review/[yatraId]", params: { yatraId: id } })} /> : null}
      <ErrorText>{error}</ErrorText>
      {needsProfile ? (
        <Button label="Complete profile now" onPress={() => router.push("/user/edit-profile")} />
      ) : null}
    </Screen>
  );
}
