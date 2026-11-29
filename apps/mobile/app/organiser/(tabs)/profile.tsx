import { router } from "expo-router";
import { useEffect, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { rpc, uploadImage } from "@/src/services/api";

export default function OrganiserProfile() {
  const { profile, signOut } = useSession();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [business, setBusiness] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void rpc<Record<string, string | null>>("get_my_organiser").then((row) => {
      if (!row) return;
      setName(row.organiser_name ?? "");
      setDescription(row.description ?? "");
      setBusiness(row.business_name ?? "");
      setLogo(row.logo_path);
    }).catch((err: Error) => setError(err.message));
  }, []);

  async function pick() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (picked.canceled || !picked.assets[0]) return;
    const path = profile?.organiserId
      ? `organisers/${profile.organiserId}/${Date.now()}.jpg`
      : `organisers/${Date.now()}.jpg`;
    await uploadImage("yatra-media", path, picked.assets[0].uri);
    setLogo(path);
  }

  async function save() {
    try {
      await rpc("upsert_my_organiser_profile", {
        p_organiser_name: name,
        p_description: description,
        p_logo_path: logo,
        p_business_name: business,
        p_upi_note: null,
      });
      setError("Saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <Screen>
      <Title>Organiser profile</Title>
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Business name" value={business} onChangeText={setBusiness} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Button label="Upload logo" tone="ghost" onPress={() => void pick()} />
      <Button label="Save" onPress={() => void save()} />
      <Muted>Completed yatras and ratings show on each public yatra page.</Muted>
      <Button label="Log out" tone="danger" onPress={() => void signOut().then(() => router.replace("/login"))} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
