import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { invoke } from "@/src/services/api";
import { colors } from "@/src/theme";

type City = { id: string; name: string };

export default function OrganiserForm() {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from("cities").select("id, name").order("name").then(({ data }) => setCities((data ?? []) as City[]));
  }, []);

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await invoke<{ email: string; temporary_password: string }>("create-organiser", {
        action: "create",
        organiser_name: name,
        contact_person: contact,
        mobile,
        email,
        city_id: cityId,
        business_name: business,
        description,
        admin_notes: notes,
      });
      setMessage(`Account created for ${result.email}. Temporary password: ${result.temporary_password}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not create the organiser. Deploy create-organiser first.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>New organiser</Title>
      <Muted>There is no public organiser sign-up. Share the temporary password privately. It is shown only once.</Muted>
      <Field label="Organiser name" value={name} onChangeText={setName} />
      <Field label="Contact person" value={contact} onChangeText={setContact} />
      <Field label="Mobile" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
      <Field label="Business name" value={business} onChangeText={setBusiness} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Field label="Admin notes" value={notes} onChangeText={setNotes} multiline />
      <Muted>City</Muted>
      {cities.map((city) => (
        <Pressable key={city.id} onPress={() => setCityId(city.id)}>
          <Text style={{ color: cityId === city.id ? colors.green : colors.ink }}>{city.name}</Text>
        </Pressable>
      ))}
      <Button label="Create account" busy={busy} onPress={() => void create()} />
      <ErrorText>{message}</ErrorText>
    </Screen>
  );
}
