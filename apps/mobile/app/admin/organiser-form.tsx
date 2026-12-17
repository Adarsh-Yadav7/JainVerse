import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { StorageImage } from "@/src/components/StorageImage";
import {
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { supabase } from "@/src/lib/supabase";
import { invoke, prepareImageForUpload, uploadImage } from "@/src/services/api";

type City = { id: string; name: string };

export default function AdminOrganiserFormScreen() {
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
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    try {
      const asset = picked.assets[0];
      const prepared = await prepareImageForUpload(asset, "qr");
      const path = `organisers/qr-${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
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

  return (
    <AdminScreen
      topBar={{ title: "New organiser" }}
      header={
        <AdminPageHeader
          title="New organiser"
          subtitle="Provision an account, attach default UPI / QR, and generate a one-time setup link."
        />
      }
    >

      <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />

      <AdminSectionHeader title="Identity & contact" />
      <AdminCard>
        <AdminInput label="Organiser name *" value={name} onChangeText={setName} placeholder="e.g. Horizon Group Trips" />
        <AdminInput label="Contact person" value={contact} onChangeText={setContact} placeholder="Full name" />
        <AdminInput
          label="Mobile"
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
          placeholder="+91..."
        />
        <AdminInput
          label="Email *"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="organiser@domain.com"
        />
      </AdminCard>

      <AdminSectionHeader title="Organisation details" />
      <AdminCard>
        <AdminInput label="Business / Sangh name" value={business} onChangeText={setBusiness} />
        <AdminInput label="Description" value={description} onChangeText={setDescription} multiline />

        <View style={{ gap: 6 }}>
          <Text style={adminType.label}>City</Text>
          <View style={s.chipWrap}>
            {cities.map((city) => {
              const selected = cityId === city.id;
              return (
                <Pressable
                  key={city.id}
                  onPress={() => setCityId(selected ? null : city.id)}
                  style={[s.chip, selected && s.chipActive]}
                >
                  <Text style={[s.chipText, selected && s.chipTextActive]}>{city.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AdminInput
          label="Admin internal notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          helper="Visible only to Admins."
        />
      </AdminCard>

      <AdminSectionHeader title="Default payment setup" subtitle="Applied across Trips unless overridden" />
      <AdminCard>
        <AdminInput
          label="Default UPI ID"
          value={upiId}
          onChangeText={setUpiId}
          autoCapitalize="none"
          placeholder="sangh@upi"
        />
        {qrPath ? (
          <View style={{ gap: 6 }}>
            <Text style={adminType.label}>Payment QR preview</Text>
            <StorageImage
              path={qrPath}
              style={s.qrPreview}
              contentFit="contain"
              fallback={<Text style={adminType.supporting}>QR preview unavailable.</Text>}
            />
          </View>
        ) : null}
        <AdminButton
          label={qrPath ? "Replace payment QR" : "Upload payment QR"}
          variant="outline"
          busy={busy}
          onPress={() => void pickQr()}
        />
      </AdminCard>

      <AdminButton
        label="Create organiser & generate setup link"
        busy={busy}
        onPress={() => void create()}
      />

      {setupLink ? (
        <AdminCard variant="tinted">
          <Text style={[adminType.cardHeading, { color: adminColors.deepPurple }]}>
            Organiser provisioned: {createdEmail}
          </Text>
          <Text style={adminType.supporting}>
            Share this one-time setup link privately so the organiser can set their own password.
          </Text>
          <AdminButton
            label="Share setup link"
            onPress={() =>
              void Share.share({
                message: `JainVerse organiser account setup for ${createdEmail}: ${setupLink}`,
              })
            }
          />
        </AdminCard>
      ) : null}
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  qrPreview: {
    width: "100%",
    height: 180,
    borderRadius: adminRadii.input,
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  chipActive: {
    backgroundColor: adminColors.primary,
    borderColor: adminColors.primary,
  },
  chipText: {
    fontFamily: adminFonts.medium,
    fontSize: 12,
    fontWeight: "500",
    color: adminColors.foreground,
  },
  chipTextActive: {
    fontFamily: adminFonts.semibold,
    fontWeight: "600",
    color: adminColors.primaryForeground,
  },
});
