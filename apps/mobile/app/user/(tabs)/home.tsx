import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Muted, Screen, Title } from "@/src/components/ui";
import { YatraCard, type YatraCardData } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Destination = { id: string; name: string };
type Organiser = { id: string; organiser_name: string; verification_status: string };

export default function HomeScreen() {
  const { profile } = useSession();
  const [upcoming, setUpcoming] = useState<YatraCardData[]>([]);
  const [recent, setRecent] = useState<YatraCardData[]>([]);
  const [limited, setLimited] = useState<YatraCardData[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [organisers, setOrganisers] = useState<Organiser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  const load = useCallback(async () => {
    const base = supabase.from("yatra_cards").select("*").eq("status", "published").gte("departure_date", today);
    const [cityRes, recentRes, destRes, orgRes] = await Promise.all([
      profile?.homeCityId ? base.eq("starting_city_id", profile.homeCityId).order("departure_date").limit(20) : base.order("departure_date").limit(20),
      supabase.from("yatra_cards").select("*").eq("status", "published").order("published_at", { ascending: false }).limit(8),
      supabase.from("destinations").select("id, name").eq("is_popular", true).eq("is_active", true),
      supabase.from("organisers").select("id, organiser_name, verification_status").eq("is_featured", true).eq("account_status", "active"),
    ]);
    if (cityRes.error) setError(cityRes.error.message);
    const rows = (cityRes.data ?? []) as YatraCardData[];
    setUpcoming(rows);
    setRecent((recentRes.data ?? []) as YatraCardData[]);
    setLimited(rows.filter((row) => row.seats_remaining > 0 && row.seats_remaining <= 8));
    setDestinations((destRes.data ?? []) as Destination[]);
    setOrganisers((orgRes.data ?? []) as Organiser[]);
  }, [profile?.homeCityId, today]);

  useEffect(() => { void load(); }, [load]);

  function open(id: string) {
    router.push({ pathname: "/yatra/[id]", params: { id } });
  }

  return (
    <Screen>
      <Title>Upcoming yatras</Title>
      <Muted>Showing departures from your home city. Search to leave from anywhere.</Muted>
      {error ? <Muted>{error}</Muted> : null}
      {upcoming.length === 0 ? <Muted>No upcoming yatras from your city yet.</Muted> : upcoming.map((item) => <YatraCard key={item.id} item={item} onPress={() => open(item.id)} />)}
      <Title>Recently published</Title>
      {recent.map((item) => <YatraCard key={`r-${item.id}`} item={item} onPress={() => open(item.id)} />)}
      <Title>Limited seats</Title>
      {limited.length === 0 ? <Muted>No yatras are close to full.</Muted> : limited.map((item) => <YatraCard key={`l-${item.id}`} item={item} onPress={() => open(item.id)} />)}
      <Title>Popular destinations</Title>
      {destinations.map((item) => (
        <Pressable key={item.id} onPress={() => router.push({ pathname: "/user/search", params: { destinationId: item.id } })}>
          <Text style={{ color: colors.green, fontWeight: "700", fontSize: 16 }}>{item.name}</Text>
        </Pressable>
      ))}
      <Title>Featured organisers</Title>
      {organisers.length === 0 ? <Muted>Admins can feature organisers after verification.</Muted> : organisers.map((item) => (
        <Text key={item.id} style={{ color: colors.ink }}>{item.organiser_name}{item.verification_status === "verified" ? " · Verified" : ""}</Text>
      ))}
    </Screen>
  );
}
