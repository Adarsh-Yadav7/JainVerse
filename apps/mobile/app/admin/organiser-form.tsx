import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Button, Card, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { invoke, uploadImage } from "@/src/services/api";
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
  const [upiId, setUpiId] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [setupLink, setSetupLink] = useState<string | null>(null);
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from("cities")
      .select("id, name")
      .order("name")
      .then(({ data }) => setCities((data ?? []) as City[]));
  }, []);

  async function pickQr() {
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    try {
      const path = `organisers/qr-${Date.now()}.jpg`;
      await uploadImage("yatra-media", path, picked.assets[0].uri);
      setQrPath(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload QR image.");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setError(null);
    setSetupLink(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedName) {
      setError("Organiser name is required.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      const result = await invoke<{ email: string; setup_link: string }>("create-organiser", {
        action: "create",
        organiser_name: trimmedName,
        contact_person: contact.trim() || trimmedName,
        mobile: mobile.trim(),
        email: trimmedEmail,
        city_id: cityId,
        business_name: business.trim(),
        description: description.trim(),
        admin_notes: notes.trim(),
        upi_id: upiId.trim(),
        upi_qr_path: qrPath,
      });
      setCreatedEmail(result.email);
      setSetupLink(result.setup_link);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create the organiser. Ensure the create-organiser function is deployed.",
      );
    } finally {
      setBusy(false);
    }
  }

  const qrUri = mediaUrl(qrPath);

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <Title>New organiser</Title>
      <Muted>
        Organiser self-sign-up is disabled. Attach their default UPI / QR now (used automatically across all their Yatras) and share the one-time setup link.
      </Muted>

      <Field label="Organiser name *" value={name} onChangeText={setName} />
      <Field label="Contact person" value={contact} onChangeText={setContact} />
      <Field label="Mobile" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
      <Field
        label="Email *"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field label="Business / Sangh name" value={business} onChangeText={setBusiness} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Field label="Default UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="sangh@upi" />

      {qrUri ? (
        <Card>
          <Text style={styles.fieldLabel}>Payment QR preview</Text>
          <Image source={{ uri: qrUri }} style={styles.qrPreview} contentFit="contain" />
        </Card>
      ) : null}
      <Button
        label={qrPath ? "Replace payment QR" : "Upload payment QR"}
        tone="ghost"
        busy={busy}
        onPress={() => void pickQr()}
      />

      <Field label="Admin notes" value={notes} onChangeText={setNotes} multiline />

      <Text style={styles.fieldLabel}>City</Text>
      <View style={styles.chipWrap}>
        {cities.map((city) => {
          const selected = cityId === city.id;
          return (
            <Pressable
              key={city.id}
              onPress={() => setCityId(city.id)}
              style={[styles.chip, selected && styles.chipActive]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>{city.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <Button label="Create organiser & generate setup link" busy={busy} onPress={() => void create()} />
      <ErrorText>{error}</ErrorText>

      {setupLink ? (
        <Card>
          <Text style={styles.successTitle}>Organiser created: {createdEmail}</Text>
          <Muted>Share this one-time setup link privately so the organiser can set their own password.</Muted>
          <Button
            label="Share setup link"
            onPress={() =>
              void Share.share({
                message: `JainVerse organiser account setup for ${createdEmail}: ${setupLink}`,
              })
            }
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  fieldLabel: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  qrPreview: { width: "100%", height: 180, borderRadius: 12, backgroundColor: colors.bgSoft },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  successTitle: { fontSize: 15, fontWeight: "700", color: colors.success },
});
