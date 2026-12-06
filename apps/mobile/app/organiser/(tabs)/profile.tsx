import {
  validateSelectedLocation,
  type SelectedLocation,
} from "@jain-yatra/shared";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { StatePlacePicker } from "@/src/components/StatePlacePicker";
import { OrganiserNotificationBell } from "@/src/components/OrganiserNotificationBell";
import { StorageImage } from "@/src/components/StorageImage";
import { Button, Card, ErrorText, Field, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { detectImageExtension, rpc, uploadImage } from "@/src/services/api";
import { fetchSavedLocation, resolveLocationId } from "@/src/services/locations";
import { colors } from "@/src/theme";

type OrganiserRecord = {
  id: string;
  organiser_name: string | null;
  business_name: string | null;
  description: string | null;
  logo_path: string | null;
  instagram_url: string | null;
  website_url: string | null;
  public_city_id: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  verification_status: string;
  account_status: string;
};

type SummaryYatra = { id: string; name: string; status: string; departure_date: string };

export default function OrganiserProfile() {
  const { profile, signOut } = useSession();

  const [organiserId, setOrganiserId] = useState<string | null>(profile?.organiserId ?? null);
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [logoErrorReason, setLogoErrorReason] = useState<string | null>(null);
  const [instagramUrl, setInstagramUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [publicCityState, setPublicCityState] = useState<string | null>(null);
  const [publicCityPlace, setPublicCityPlace] = useState<SelectedLocation | null>(null);
  const [upiId, setUpiId] = useState("");
  const [upiQrPath, setUpiQrPath] = useState<string | null>(null);
  const [qrErrorReason, setQrErrorReason] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState("unverified");
  const [accountStatus, setAccountStatus] = useState("active");
  const [rating, setRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [completedYatras, setCompletedYatras] = useState<SummaryYatra[]>([]);
  const [publishedGalleries, setPublishedGalleries] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pickingMediaRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const row = await rpc<OrganiserRecord | null>("get_my_organiser");
      if (row) {
        setOrganiserId(row.id);
        setName(row.organiser_name ?? "");
        setBusiness(row.business_name ?? "");
        setDescription(row.description ?? "");
        setLogo(row.logo_path ?? null);
        setLogoErrorReason(null);
        setInstagramUrl(row.instagram_url ?? "");
        setWebsiteUrl(row.website_url ?? "");
        const savedCity = await fetchSavedLocation("city", row.public_city_id);
        setPublicCityState(savedCity?.state ?? null);
        setPublicCityPlace(savedCity?.place ?? null);
        setUpiId(row.upi_id ?? "");
        setUpiQrPath(row.upi_qr_path ?? null);
        setQrErrorReason(null);
        setVerificationStatus(row.verification_status ?? "unverified");
        setAccountStatus(row.account_status ?? "active");

        const [avg, count, completedRes, galleriesRes] = await Promise.all([
          rpc<number>("organiser_rating", { p_organiser_id: row.id }).catch(() => 0),
          rpc<number>("organiser_review_count", { p_organiser_id: row.id }).catch(() => 0),
          supabase
            .from("yatras")
            .select("id, name, status, departure_date")
            .eq("organiser_id", row.id)
            .eq("status", "completed")
            .order("departure_date", { ascending: false })
            .limit(5),
          supabase
            .from("organiser_yatra_galleries")
            .select("id", { count: "exact", head: true })
            .eq("organiser_id", row.id)
            .eq("status", "published"),
        ]);
        setRating(Number(avg ?? 0));
        setReviewCount(Number(count ?? 0));
        setCompletedYatras((completedRes.data ?? []) as SummaryYatra[]);
        setPublishedGalleries(galleriesRes.count ?? 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (pickingMediaRef.current) return;
      void load();
    }, [load]),
  );

  async function persistMediaPatch(patch: { logoPath?: string | null; qrPath?: string | null }) {
    if (!name.trim()) return false;
    await rpc("upsert_my_organiser_profile", {
      p_organiser_name: name.trim(),
      p_description: description.trim(),
      p_logo_path: patch.logoPath ?? logo,
      p_business_name: business.trim(),
      p_upi_note: null,
      p_instagram_url: null,
      p_website_url: null,
      p_public_city_id: null,
      p_upi_id: null,
      p_upi_qr_path: patch.qrPath ?? upiQrPath,
    });
    return true;
  }

  async function pickLogo() {
    setError(null);
    setStatusMessage(null);
    pickingMediaRef.current = true;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.75,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      setBusy(true);
      const asset = picked.assets[0];
      const targetOrgId = organiserId ?? profile?.organiserId;
      const ext = detectImageExtension(asset);
      const path = targetOrgId
        ? `organisers/${targetOrgId}/${Date.now()}.${ext}`
        : `organisers/${Date.now()}.${ext}`;
      await uploadImage("yatra-media", path, asset.uri, { base64: asset.base64 });
      setLogo(path);
      setLogoErrorReason(null);
      const savedNow = await persistMediaPatch({ logoPath: path });
      setStatusMessage(
        savedNow ? "Logo uploaded and saved." : "Logo uploaded. Enter Display name and tap Save profile to apply.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload logo.");
    } finally {
      setBusy(false);
      pickingMediaRef.current = false;
    }
  }

  async function pickQr() {
    setError(null);
    setStatusMessage(null);
    pickingMediaRef.current = true;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      setBusy(true);
      const asset = picked.assets[0];
      const targetOrgId = organiserId ?? profile?.organiserId;
      const ext = detectImageExtension(asset);
      const path = targetOrgId
        ? `organisers/${targetOrgId}/qr-${Date.now()}.${ext}`
        : `organisers/qr-${Date.now()}.${ext}`;
      await uploadImage("yatra-media", path, asset.uri, { base64: asset.base64 });
      setUpiQrPath(path);
      setQrErrorReason(null);
      const savedNow = await persistMediaPatch({ qrPath: path });
      setStatusMessage(
        savedNow
          ? "Payment QR uploaded and saved."
          : "Payment QR uploaded. Enter Display name and tap Save profile to apply.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload payment QR.");
    } finally {
      setBusy(false);
      pickingMediaRef.current = false;
    }
  }

  async function save() {
    if (!name.trim()) {
      setError("Display name is required.");
      return;
    }
    const cityValidation = validateSelectedLocation({
      label: "Public city",
      selectedState: publicCityState,
      selectedPlace: publicCityPlace,
      required: false,
    });
    if (cityValidation) {
      setError(cityValidation);
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const resolvedCityId = publicCityPlace
        ? await resolveLocationId("city", publicCityPlace)
        : null;
      await rpc("upsert_my_organiser_profile", {
        p_organiser_name: name.trim(),
        p_description: description.trim(),
        p_logo_path: logo,
        p_business_name: business.trim(),
        p_upi_note: null,
        p_instagram_url: instagramUrl.trim(),
        p_website_url: websiteUrl.trim(),
        p_public_city_id: resolvedCityId,
        p_upi_id: upiId.trim(),
        p_upi_qr_path: upiQrPath,
      });
      if (publicCityPlace && resolvedCityId) {
        setPublicCityPlace({ ...publicCityPlace, id: resolvedCityId });
      }
      setStatusMessage("Organiser profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Title>Organiser profile</Title>
        <OrganiserNotificationBell />
      </View>

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading profile…</Muted>
        </Card>
      ) : (
        <>
          <Card>
            <View style={styles.badgeRow}>
              <Pill label={`Verification: ${verificationStatus}`} />
              <Pill label={`Account: ${accountStatus}`} />
            </View>
            <Text style={styles.statsLine}>
              Rating: {reviewCount > 0 ? `${rating.toFixed(1)} ★ (${reviewCount} reviews)` : "No reviews yet"} ·{" "}
              {publishedGalleries} published galleries
            </Text>
            {profile?.organiserId ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Preview public profile"
                    tone="ghost"
                    onPress={() =>
                      router.push({ pathname: "/organiser/preview-profile", params: { id: profile.organiserId! } })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="View reviews"
                    tone="ghost"
                    onPress={() => router.push("/organiser/reviews")}
                  />
                </View>
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={styles.logoRow}>
              <StorageImage
                path={logo}
                style={styles.logo}
                contentFit="cover"
                onLoadFailed={(reason) => setLogoErrorReason(reason ?? "Could not load image")}
                fallback={
                  <View style={[styles.logo, styles.logoFallback]}>
                    <Text style={styles.logoInitials}>
                      {(name || "JV").slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                }
              />
              <View style={{ flex: 1, gap: 4 }}>
                <Button label="Upload logo" tone="ghost" busy={busy} onPress={() => void pickLogo()} />
                {logoErrorReason ? (
                  <Muted>Stored logo could not be loaded. Tap Upload logo to re-upload.</Muted>
                ) : null}
              </View>
            </View>
            {statusMessage ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{statusMessage}</Text>
              </View>
            ) : null}
            <ErrorText>{error}</ErrorText>

            <Field label="Display name *" value={name} onChangeText={setName} />
            <Field label="Business / Sangh name" value={business} onChangeText={setBusiness} />
            <Field label="Description" value={description} onChangeText={setDescription} multiline />
            <Field
              label="Instagram URL"
              value={instagramUrl}
              onChangeText={setInstagramUrl}
              placeholder="https://instagram.com/..."
              autoCapitalize="none"
            />
            <Field
              label="Website URL"
              value={websiteUrl}
              onChangeText={setWebsiteUrl}
              placeholder="https://..."
              autoCapitalize="none"
            />
            <Field
              label="Default UPI ID (used across Yatras unless overridden)"
              value={upiId}
              onChangeText={setUpiId}
              placeholder="sangh@upi"
              autoCapitalize="none"
            />
            <StorageImage
              path={upiQrPath}
              style={{ width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.bgSoft }}
              contentFit="contain"
              onLoadFailed={(reason) => setQrErrorReason(reason ?? "Could not load image")}
              fallback={
                <Muted>
                  {upiQrPath && qrErrorReason
                    ? "Stored payment QR could not be loaded. Tap Replace default payment QR to re-upload."
                    : "No default payment QR uploaded yet."}
                </Muted>
              }
            />
            <Button
              label={upiQrPath ? "Replace default payment QR" : "Upload default payment QR"}
              tone="ghost"
              busy={busy}
              onPress={() => void pickQr()}
            />

            <StatePlacePicker
              label="Public city"
              kind="city"
              selectedState={publicCityState}
              selectedPlace={publicCityPlace}
              onChangeState={setPublicCityState}
              onChangePlace={setPublicCityPlace}
              placePlaceholder="Type your city or town..."
              allowClear
            />

            <Button label="Save profile" busy={busy} onPress={() => void save()} />
          </Card>

          {completedYatras.length > 0 ? (
            <Card>
              <Text style={styles.sectionTitle}>Completed Yatras & photo galleries</Text>
              {completedYatras.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    router.push({ pathname: "/organiser/gallery/[yatraId]", params: { yatraId: item.id } })
                  }
                  style={styles.yatraLinkRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.yatraLinkName}>{item.name}</Text>
                    <Muted>{item.departure_date}</Muted>
                  </View>
                  <Text style={styles.yatraLinkAction}>Photos →</Text>
                </Pressable>
              ))}
            </Card>
          ) : null}

          <Button
            label="Log out"
            tone="danger"
            onPress={() => void signOut().then(() => router.replace("/login"))}
          />
        </>
      )}

      {statusMessage ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{statusMessage}</Text>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statsLine: { fontSize: 13.5, fontWeight: "600", color: colors.ink, marginTop: 4 },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.purpleSoft },
  logoFallback: { alignItems: "center", justifyContent: "center" },
  logoInitials: { fontSize: 20, fontWeight: "700", color: colors.purpleDark },
  fieldLabel: { color: colors.ink, fontWeight: "600", fontSize: 14, marginTop: 4 },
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
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  yatraLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  yatraLinkName: { fontSize: 14, fontWeight: "700", color: colors.ink },
  yatraLinkAction: { fontSize: 13, fontWeight: "700", color: colors.purple },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
