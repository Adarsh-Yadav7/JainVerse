import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { ageYears } from "@jain-yatra/shared";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";
import { useSession } from "@/src/features/auth/SessionProvider";

type City = { id: string; name: string };

export default function CompleteProfileScreen() {
  const { refresh } = useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from("cities").select("id, name").eq("is_active", true).order("name").then(({ data }) => {
      setCities((data ?? []) as City[]);
    });
  }, []);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new Error("Use a date of birth like 1998-04-12.");
      await rpc("complete_user_profile", {
        p_full_name: name,
        p_dob: dob,
        p_email: email,
        p_home_city_id: cityId,
        p_photo_path: null,
        p_emergency_name: null,
        p_emergency_phone: null,
      });
      await refresh();
      router.replace("/user/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  const age = ageYears(dob);

  return (
    <Screen>
      <Title>Your profile</Title>
      <Muted>Date of birth is stored as a date. Age is calculated whenever it is shown, and organisers see age rather than the full date.</Muted>
      <Field label="Full name" value={name} onChangeText={setName} />
      <Field label="Email (optional)" autoCapitalize="none" value={email} onChangeText={setEmail} />
      <Field label="Date of birth" placeholder="YYYY-MM-DD" value={dob} onChangeText={setDob} />
      {age != null ? <Muted>Current age: {age}</Muted> : null}
      <Muted>Home city</Muted>
      {cities.map((city) => (
        <Pressable key={city.id} onPress={() => setCityId(city.id)}>
          <Text style={{ color: cityId === city.id ? colors.green : colors.ink, fontWeight: cityId === city.id ? "700" : "400" }}>{city.name}</Text>
        </Pressable>
      ))}
      <Button label="Save profile" busy={busy} onPress={() => void save()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
