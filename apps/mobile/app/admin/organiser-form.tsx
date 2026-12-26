import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [upiId, setUpiId] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [createdOrganiserId, setCreatedOrganiserId] = useState<string | null>(null);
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
    setCreatedOrganiserId(null);
    setCreatedEmail(null);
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
    if (password.length < 8 || password.trim().length === 0) {
      setError("Temporary password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Temporary passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const result = await invoke<{ organiser_id: string; email: string }>("create-organiser", {
        action: "create",
        organiser_name: trimmedName,
        contact_person: contact.trim() || trimmedName,
        mobile: mobile.trim(),
        email: trimmedEmail,
        password,
        city_id: cityId,
        business_name: business.trim(),
        description: description.trim(),
        admin_notes: notes.trim(),
        upi_id: upiId.trim(),
        upi_qr_path: qrPath,
      });
      setCreatedOrganiserId(result.organiser_id);
      setCreatedEmail(result.email);
      setName("");
      setContact("");
      setMobile("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setBusiness("");
      setDescription("");
      setNotes("");
      setUpiId("");
      setQrPath(null);
      setCityId(null);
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
          subtitle="Provision an account with a temporary login password and default UPI / QR."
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

      <AdminSectionHeader
        title="Temporary login password"
        subtitle="Organiser signs in with this password and can update it via email from Profile"
      />
      <AdminCard>
        <AdminInput
          label="Temporary password *"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          placeholder="At least 8 characters"
        />
        <AdminInput
          label="Confirm temporary password *"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          placeholder="Re-enter temporary password"
          helper="Share this temporary password privately with the organiser."
        />
        <Pressable
          onPress={() => setShowPassword((prev) => !prev)}
          hitSlop={8}
          style={s.togglePasswordBtn}
          accessibilityRole="button"
          accessibilityLabel={showPassword ? "Hide password" : "Show password"}
        >
          <Text style={s.togglePasswordText}>
            {showPassword ? "Hide password" : "Show password"}
          </Text>
        </Pressable>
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
        label="Create organiser"
        busy={busy}
        onPress={() => void create()}
      />

      {createdOrganiserId && createdEmail ? (
        <AdminCard variant="tinted">
          <Text style={[adminType.cardHeading, { color: adminColors.deepPurple }]}>
            Organiser created: {createdEmail}
          </Text>
          <Text style={adminType.supporting}>
            The organiser can log in right away using {createdEmail} and the temporary password you
            set. To change it later, they can use Update Password in their profile to receive a
            setup link on their registered email.
          </Text>
          <AdminButton
            label="View organiser"
            onPress={() =>
              router.replace({
                pathname: "/admin/organiser/[id]",
                params: { id: createdOrganiserId },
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
  togglePasswordBtn: {
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  togglePasswordText: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    color: adminColors.primary,
  },
});
