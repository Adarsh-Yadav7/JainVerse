import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

type Named = { id: string; name: string };

export default function YatraEditor() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { profile } = useSession();
  const [cities, setCities] = useState<Named[]>([]);
  const [destinations, setDestinations] = useState<Named[]>([]);
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [departure, setDeparture] = useState("");
  const [ret, setRet] = useState("");
  const [seats, setSeats] = useState("40");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [itinerary, setItinerary] = useState("");
  const [stay, setStay] = useState("");
  const [transport, setTransport] = useState("");
  const [food, setFood] = useState("");
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [terms, setTerms] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [upi, setUpi] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yatraId, setYatraId] = useState<string | null>(params.id ?? null);

  useEffect(() => {
    void Promise.all([
      supabase.from("cities").select("id, name").order("name"),
      supabase.from("destinations").select("id, name").order("name"),
    ]).then(([cityRes, destRes]) => {
      setCities((cityRes.data ?? []) as Named[]);
      setDestinations((destRes.data ?? []) as Named[]);
    });
    if (!params.id) return;
    void supabase.from("yatras").select("*").eq("id", params.id).maybeSingle().then(({ data }) => {
      if (!data) return;
      setName(data.name as string);
      setCityId(data.starting_city_id as string);
      setDestinationId(data.destination_id as string);
      setDeparture(data.departure_date as string);
      setRet(data.return_date as string);
      setSeats(String(data.total_seats));
      setPrice(String(data.package_price));
      setDescription((data.description as string | null) ?? "");
      setItinerary((data.itinerary_text as string | null) ?? "");
      setStay((data.accommodation as string | null) ?? "");
      setTransport((data.transportation as string | null) ?? "");
      setFood((data.food as string | null) ?? "");
      setIncluded((data.inclusions as string | null) ?? "");
      setExcluded((data.exclusions as string | null) ?? "");
      setTerms((data.terms as string | null) ?? "");
      setMinAge(data.min_age ? String(data.min_age) : "");
      setMaxAge(data.max_age ? String(data.max_age) : "");
      setUpi((data.upi_id as string | null) ?? "");
      setQrPath((data.upi_qr_path as string | null) ?? null);
      setCover((data.cover_path as string | null) ?? null);
    });
  }, [params.id]);

  function payload() {
    return {
      name: name.trim(),
      starting_city_id: cityId,
      destination_id: destinationId,
      departure_date: departure,
      return_date: ret,
      total_seats: Number(seats),
      package_price: Number(price),
      description,
      itinerary_text: itinerary,
      accommodation: stay,
      transportation: transport,
      food,
      inclusions: included,
      exclusions: excluded,
      terms,
      min_age: minAge ? Number(minAge) : null,
      max_age: maxAge ? Number(maxAge) : null,
      upi_id: upi,
      upi_qr_path: qrPath,
      cover_path: cover,
      updated_at: new Date().toISOString(),
    };
  }

  async function save() {
    setError(null);
    if (!profile?.organiserId || !cityId || !destinationId || !name.trim()) {
      setError("Name, city, and destination are required.");
      return;
    }
    const body = { ...payload(), organiser_id: profile.organiserId };
    if (yatraId) {
      const { error: updateError } = await supabase.from("yatras").update(body).eq("id", yatraId);
      if (updateError) setError(updateError.message);
      else setError("Draft saved.");
      return;
    }
    const { data, error: insertError } = await supabase.from("yatras").insert(body).select("id").single();
    if (insertError) setError(insertError.message);
    else {
      setYatraId(data.id as string);
      setError("Draft saved.");
    }
  }

  async function publish() {
    try {
      if (!yatraId) {
        setError("Save the draft first.");
        return;
      }
      const status = await rpc<string>("publish_yatra", { p_yatra_id: yatraId });
      setError(status === "pending_review" ? "Sent to admin for review. The first few yatras need approval." : "Published.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish.");
    }
  }

  async function pick(kind: "cover" | "qr") {
    if (!yatraId) {
      setError("Save the draft before uploading images.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (picked.canceled || !picked.assets[0]) return;
    const path = `${yatraId}/${kind}.jpg`;
    await uploadImage("yatra-media", path, picked.assets[0].uri);
    if (kind === "cover") setCover(path);
    else setQrPath(path);
    await supabase.from("yatras").update(kind === "cover" ? { cover_path: path } : { upi_qr_path: path }).eq("id", yatraId);
  }

  return (
    <Screen>
      <Title>{yatraId ? "Edit yatra" : "New yatra"}</Title>
      <Field label="Yatra name" value={name} onChangeText={setName} />
      <Muted>Starting city</Muted>
      {cities.map((city) => <Pressable key={city.id} onPress={() => setCityId(city.id)}><Text style={{ color: cityId === city.id ? colors.green : colors.ink }}>{city.name}</Text></Pressable>)}
      <Muted>Destination</Muted>
      {destinations.map((item) => <Pressable key={item.id} onPress={() => setDestinationId(item.id)}><Text style={{ color: destinationId === item.id ? colors.green : colors.ink }}>{item.name}</Text></Pressable>)}
      <Field label="Departure date" placeholder="YYYY-MM-DD" value={departure} onChangeText={setDeparture} />
      <Field label="Return date" placeholder="YYYY-MM-DD" value={ret} onChangeText={setRet} />
      <Field label="Total seats" keyboardType="numeric" value={seats} onChangeText={setSeats} />
      <Field label="Price per person" keyboardType="numeric" value={price} onChangeText={setPrice} />
      <Field label="Minimum age" keyboardType="numeric" value={minAge} onChangeText={setMinAge} />
      <Field label="Maximum age" keyboardType="numeric" value={maxAge} onChangeText={setMaxAge} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Field label="Day-wise itinerary" value={itinerary} onChangeText={setItinerary} multiline />
      <Field label="Accommodation" value={stay} onChangeText={setStay} />
      <Field label="Transportation" value={transport} onChangeText={setTransport} />
      <Field label="Food" value={food} onChangeText={setFood} />
      <Field label="Included" value={included} onChangeText={setIncluded} multiline />
      <Field label="Excluded" value={excluded} onChangeText={setExcluded} multiline />
      <Field label="Cancellation policy" value={terms} onChangeText={setTerms} multiline />
      <Field label="UPI ID for this yatra" value={upi} onChangeText={setUpi} autoCapitalize="none" />
      <Button label="Save draft" onPress={() => void save()} />
      <Button label="Upload cover" tone="ghost" onPress={() => void pick("cover")} />
      <Button label="Upload payment QR" tone="ghost" onPress={() => void pick("qr")} />
      <Button label="Preview public page" tone="ghost" onPress={() => yatraId && router.push({ pathname: "/yatra/[id]", params: { id: yatraId } })} />
      <Button label="Publish" onPress={() => void publish()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
