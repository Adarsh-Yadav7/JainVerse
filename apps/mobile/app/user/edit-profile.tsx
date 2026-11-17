import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

type City = { id: string; name: string };

export default function EditProfileScreen() {
  const { profile, refresh } = useSession();
  const [name, setName] = useState(profile?.fullName ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [dob, setDob] = useState(profile?.dateOfBirth ?? "");
  const [cityId, setCityId] = useState<string | null>(profile?.homeCityId ?? null);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [cities, setCities] = useState<City[]>([]);
  const [photo, setPhoto] = useState<string | null>(profile?.photoPath ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from("cities").select("id, name").eq("is_active", true).order("name").then(({ data }) => setCities((data ?? []) as City[]));
    if (!profile) return;
    void supabase.from("user_profiles").select("emergency_contact_name, emergency_contact_phone").eq("user_id", profile.userId).maybeSingle().then(({ data }) => {
      setEmergencyName((data?.emergency_contact_name as string | null) ?? "");
      setEmergencyPhone((data?.emergency_contact_phone as string | null) ?? "");
    });
  }, [profile]);

  async function pickPhoto() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (picked.canceled || !picked.assets[0] || !profile) return;
    const path = `profiles/${profile.userId}.jpg`;
    await uploadImage("yatra-media", path, picked.assets[0].uri);
    setPhoto(path);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await rpc("complete_user_profile", {
        p_full_name: name,
        p_dob: dob,
        p_email: email,
        p_home_city_id: cityId,
        p_photo_path: photo,
        p_emergency_name: emergencyName,
        p_emergency_phone: emergencyPhone,
      });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>Edit profile</Title>
      <Field label="Full name" value={name} onChangeText={setName} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
      <Field label="Date of birth" value={dob} onChangeText={setDob} />
      <Field label="Emergency contact name" value={emergencyName} onChangeText={setEmergencyName} />
      <Field label="Emergency contact phone" value={emergencyPhone} onChangeText={setEmergencyPhone} />
      <Muted>Home city</Muted>
      {cities.map((city) => (
        <Pressable key={city.id} onPress={() => setCityId(city.id)}>
          <Text style={{ color: cityId === city.id ? colors.green : colors.ink }}>{city.name}</Text>
        </Pressable>
      ))}
      <Button label="Change photo" tone="ghost" onPress={() => void pickPhoto()} />
      <Button label="Save" busy={busy} onPress={() => void save()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
