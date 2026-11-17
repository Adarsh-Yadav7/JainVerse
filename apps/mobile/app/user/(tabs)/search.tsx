import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Button, Field, Muted, Screen, Title } from "@/src/components/ui";
import { YatraCard, type YatraCardData } from "@/src/components/YatraCard";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Named = { id: string; name: string };

export default function SearchScreen() {
  const params = useLocalSearchParams<{ destinationId?: string }>();
  const [cities, setCities] = useState<Named[]>([]);
  const [destinations, setDestinations] = useState<Named[]>([]);
  const [cityId, setCityId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState<string | null>(params.destinationId ?? null);
  const [organiser, setOrganiser] = useState("");
  const [date, setDate] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minDays, setMinDays] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [minRating, setMinRating] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [seatsOnly, setSeatsOnly] = useState(false);
  const [rows, setRows] = useState<YatraCardData[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      supabase.from("cities").select("id, name").eq("is_active", true).order("name"),
      supabase.from("destinations").select("id, name").eq("is_active", true).order("name"),
    ]).then(([citiesRes, destRes]) => {
      setCities((citiesRes.data ?? []) as Named[]);
      setDestinations((destRes.data ?? []) as Named[]);
    });
  }, []);

  useEffect(() => {
    if (params.destinationId) setDestinationId(params.destinationId);
  }, [params.destinationId]);

  async function search() {
    setError(null);
    let query = supabase.from("yatra_cards").select("*").eq("status", "published").gte("departure_date", new Date().toISOString().slice(0, 10));
    if (cityId) query = query.eq("starting_city_id", cityId);
    if (destinationId) query = query.eq("destination_id", destinationId);
    if (organiser.trim()) query = query.ilike("organiser_name", `%${organiser.trim()}%`);
    if (date) query = query.gte("departure_date", date);
    if (minPrice) query = query.gte("package_price", Number(minPrice));
    if (maxPrice) query = query.lte("package_price", Number(maxPrice));
    if (verifiedOnly) query = query.eq("verification_status", "verified");
    const { data, error: queryError } = await query.order("departure_date").limit(100);
    if (queryError) {
      setError(queryError.message);
      return;
    }
    let next = (data ?? []) as (YatraCardData & { duration_days: number; organiser_rating: number })[];
    if (minDays) next = next.filter((row) => Number(row.duration_days) >= Number(minDays));
    if (maxDays) next = next.filter((row) => Number(row.duration_days) <= Number(maxDays));
    if (minRating) next = next.filter((row) => Number(row.organiser_rating) >= Number(minRating));
    if (seatsOnly) next = next.filter((row) => row.seats_remaining > 0);
    setRows(next);
  }

  return (
    <Screen>
      <Title>Search</Title>
      <Muted>A traveller in Indore can still look for a yatra that starts in Pune and goes to Shikharji.</Muted>
      <Muted>Starting city</Muted>
      {cities.map((city) => (
        <Pressable key={city.id} onPress={() => setCityId(city.id === cityId ? null : city.id)}>
          <Text style={{ color: cityId === city.id ? colors.green : colors.ink }}>{city.name}</Text>
        </Pressable>
      ))}
      <Muted>Destination</Muted>
      {destinations.map((item) => (
        <Pressable key={item.id} onPress={() => setDestinationId(item.id === destinationId ? null : item.id)}>
          <Text style={{ color: destinationId === item.id ? colors.green : colors.ink }}>{item.name}</Text>
        </Pressable>
      ))}
      <Field label="Organiser name" value={organiser} onChangeText={setOrganiser} />
      <Field label="Departure on or after" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
      <Field label="Minimum price" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} />
      <Field label="Maximum price" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} />
      <Field label="Minimum days" keyboardType="numeric" value={minDays} onChangeText={setMinDays} />
      <Field label="Maximum days" keyboardType="numeric" value={maxDays} onChangeText={setMaxDays} />
      <Field label="Minimum organiser rating" keyboardType="numeric" value={minRating} onChangeText={setMinRating} />
      <Button label={verifiedOnly ? "Verified organisers: on" : "Verified organisers: off"} tone="ghost" onPress={() => setVerifiedOnly((value) => !value)} />
      <Button label={seatsOnly ? "Available seats only: on" : "Available seats only: off"} tone="ghost" onPress={() => setSeatsOnly((value) => !value)} />
      <Button label="Search yatras" onPress={() => void search()} />
      <ErrorText>{error}</ErrorText>
      {rows.map((item) => (
        <YatraCard key={item.id} item={item} onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: item.id } })} />
      ))}
    </Screen>
  );
}

function ErrorText({ children }: { children: string | null }) {
  if (!children) return null;
  return <Muted>{children}</Muted>;
}
