import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ReasonModal } from "@/src/components/ReasonModal";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { invoke, rpc, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

type City = { id: string; name: string };

type OrganiserRecord = {
  id: string;
  organiser_name: string;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  city_id: string | null;
  public_city_id: string | null;
  business_name: string | null;
  description: string | null;
  logo_path: string | null;
  instagram_url: string | null;
  website_url: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  verification_status: string;
  account_status: string;
  blocked_reason: string | null;
  blocked_at: string | null;
  is_featured: boolean;
  admin_notes: string | null;
  city_name: string | null;
  average_rating: number;
  review_count: number;
};

type OrganiserYatra = {
  id: string;
  name: string;
  status: string;
  is_hidden: boolean;
  departure_date: string;
  return_date: string;
  total_seats: number;
  confirmed_count: number;
  package_price: number;
  starting_city_name: string;
  destination_name: string;
};

type OrganiserReview = {
  id: string;
  yatra_name: string;
  reviewer_name: string;
  rating: number;
  body: string | null;
  status: string;
  removed_reason: string | null;
  created_at: string;
};

type OrganiserComplaint = {
  id: string;
  target_type: string;
  body: string;
  status: string;
  resolution: string | null;
  created_by_name: string;
  created_at: string;
};

type DetailResponse = {
  organiser: OrganiserRecord;
  yatras: OrganiserYatra[];
  reviews: OrganiserReview[];
  complaints: OrganiserComplaint[];
};

export default function AdminOrganiserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [cities, setCities] = useState<City[]>([]);

  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [instagram, setInstagram] = useState("");
  const [website, setWebsite] = useState("");
  const [notes, setNotes] = useState("");
  const [upiId, setUpiId] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [res, citiesRes] = await Promise.all([
        rpc<DetailResponse>("admin_get_organiser_detail", { p_id: id }),
        supabase.from("cities").select("id, name").order("name"),
      ]);
      setDetail(res);
      setCities((citiesRes.data ?? []) as City[]);
      const org = res.organiser;
      setName(org.organiser_name ?? "");
      setContact(org.contact_person ?? "");
      setMobile(org.mobile ?? "");
      setEmail(org.email ?? "");
      setCityId(org.public_city_id ?? org.city_id ?? null);
      setBusiness(org.business_name ?? "");
      setDescription(org.description ?? "");
      setInstagram(org.instagram_url ?? "");
      setWebsite(org.website_url ?? "");
      setNotes(org.admin_notes ?? "");
      setUpiId(org.upi_id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser details.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile() {
    if (!id || !name.trim()) {
      setError("Organiser name is required.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_edit_organiser", {
        p_id: id,
        p_organiser_name: name.trim(),
        p_contact_person: contact.trim() || null,
        p_mobile: mobile.trim() || null,
        p_email: email.trim() || null,
        p_city_id: cityId,
        p_business_name: business.trim() || null,
        p_description: description.trim() || null,
        p_instagram_url: instagram.trim() || null,
        p_website_url: website.trim() || null,
        p_admin_notes: notes.trim() || null,
      });
      await rpc("admin_update_organiser_qr", {
        p_id: id,
        p_upi_id: upiId.trim() || null,
        p_upi_qr_path: detail?.organiser.upi_qr_path ?? null,
      });
      setMessage("Organiser details saved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update organiser.");
    } finally {
      setBusy(false);
    }
  }

  async function replaceQr() {
    if (!id) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const path = `organisers/${id}/qr-${Date.now()}.jpg`;
      await uploadImage("yatra-media", path, picked.assets[0].uri);
      await rpc("admin_update_organiser_qr", {
        p_id: id,
        p_upi_id: upiId.trim() || null,
        p_upi_qr_path: path,
      });
      setMessage("Payment QR updated.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update QR.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBlock(reason: string) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_organiser_block", { p_id: id, p_blocked: true, p_reason: reason });
      setBlockModalOpen(false);
      setMessage("Organiser blocked. Existing Yatras and bookings have been preserved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block organiser.");
    } finally {
      setBusy(false);
    }
  }

  function confirmUnblock() {
    if (!id || !detail) return;
    Alert.alert("Unblock organiser?", `Restore account access for ${detail.organiser.organiser_name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unblock",
        onPress: () =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              await rpc("admin_set_organiser_block", { p_id: id, p_blocked: false, p_reason: null });
              setMessage("Organiser unblocked.");
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unblock organiser.");
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  }

  async function toggleVerification(next: "verified" | "revoked") {
    if (!id || !detail) return;
    setBusy(true);
    setError(null);
    try {
      await rpc("admin_update_organiser", {
        p_id: id,
        p_verification: next,
        p_account_status: detail.organiser.account_status,
        p_featured: detail.organiser.is_featured,
        p_notes: detail.organiser.admin_notes,
        p_reason: next === "verified" ? "Verified by admin" : "Verification revoked by admin",
      });
      setMessage(next === "verified" ? "Organiser verified." : "Verification revoked.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update verification.");
    } finally {
      setBusy(false);
    }
  }

  async function sendSetupLink() {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      const result = await invoke<{ setup_link: string; email: string }>("create-organiser", {
        action: "reset",
        organiser_id: id,
      });
      await Share.share({
        message: `JainVerse organiser setup/reset link for ${result.email}: ${result.setup_link}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate setup link.");
    } finally {
      setBusy(false);
    }
  }

  const org = detail?.organiser;
  const isBlocked = org ? org.account_status !== "active" : false;
  const qrUri = mediaUrl(org?.upi_qr_path);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>

        {loading && !detail ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading organiser profile…</Muted>
          </Card>
        ) : !org ? (
          <Card>
            <ErrorText>{error ?? "Organiser not found."}</ErrorText>
          </Card>
        ) : (
          <>
            <Title>{org.organiser_name}</Title>
            <View style={styles.badgeRow}>
              <Pill label={`Verification: ${org.verification_status}`} />
              <Pill label={`Account: ${org.account_status}`} />
              {org.is_featured ? <Pill label="Featured" /> : null}
            </View>
            <Muted>
              Rating: {org.review_count > 0 ? `${Number(org.average_rating).toFixed(1)} ★ (${org.review_count} reviews)` : "No reviews yet"} ·{" "}
              {detail.yatras.length} Yatras · {detail.complaints.length} complaints
            </Muted>

            {isBlocked && org.blocked_reason ? (
              <Card>
                <Text style={styles.warnTitle}>Blocked / Suspended</Text>
                <Muted>Reason: {org.blocked_reason}</Muted>
                {org.blocked_at ? <Muted>At: {org.blocked_at.slice(0, 16).replace("T", " ")}</Muted> : null}
              </Card>
            ) : null}

            <Card>
              <Text style={styles.sectionTitle}>Access & verification</Text>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  {org.verification_status !== "verified" ? (
                    <Button
                      label="Verify"
                      tone="ghost"
                      busy={busy}
                      onPress={() => void toggleVerification("verified")}
                    />
                  ) : (
                    <Button
                      label="Revoke verify"
                      tone="ghost"
                      busy={busy}
                      onPress={() => void toggleVerification("revoked")}
                    />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  {isBlocked ? (
                    <Button label="Unblock organiser" tone="ghost" busy={busy} onPress={confirmUnblock} />
                  ) : (
                    <Button
                      label="Block organiser"
                      tone="danger"
                      busy={busy}
                      onPress={() => setBlockModalOpen(true)}
                    />
                  )}
                </View>
              </View>
              <Button label="Send password setup link" tone="ghost" busy={busy} onPress={() => void sendSetupLink()} />
            </Card>

            {message ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{message}</Text>
              </View>
            ) : null}
            <ErrorText>{error}</ErrorText>

            <Card>
              <Text style={styles.sectionTitle}>Edit organiser details</Text>
              <Field label="Organiser name *" value={name} onChangeText={setName} />
              <Field label="Contact person" value={contact} onChangeText={setContact} />
              <Field label="Mobile" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
              <Field label="Business / Sangh name" value={business} onChangeText={setBusiness} />
              <Field label="Description" value={description} onChangeText={setDescription} multiline />
              <Field label="Instagram URL" value={instagram} onChangeText={setInstagram} autoCapitalize="none" />
              <Field label="Website URL" value={website} onChangeText={setWebsite} autoCapitalize="none" />
              <Field label="Default UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
              {qrUri ? (
                <Image source={{ uri: qrUri }} style={styles.qrPreview} contentFit="contain" />
              ) : (
                <Muted>No payment QR uploaded yet.</Muted>
              )}
              <Button label="Upload / replace payment QR" tone="ghost" busy={busy} onPress={() => void replaceQr()} />
              <Field label="Admin internal notes" value={notes} onChangeText={setNotes} multiline />

              <Text style={styles.fieldLabel}>City</Text>
              <View style={styles.chipWrap}>
                {cities.map((c) => {
                  const active = cityId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCityId(c.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Button label="Save organiser changes" busy={busy} onPress={() => void saveProfile()} />
            </Card>

            <Text style={styles.sectionTitle}>Yatra history ({detail.yatras.length})</Text>
            {detail.yatras.length === 0 ? (
              <Card>
                <Muted>No Yatras created by this organiser yet.</Muted>
              </Card>
            ) : (
              detail.yatras.map((y) => (
                <Pressable
                  key={y.id}
                  onPress={() => router.push({ pathname: "/admin/yatra/[id]", params: { id: y.id } })}
                >
                  <Card>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{y.name}</Text>
                      <Pill label={y.is_hidden ? "hidden" : y.status} />
                    </View>
                    <Muted>
                      {y.starting_city_name} → {y.destination_name} · {y.departure_date}
                    </Muted>
                    <Muted>
                      {y.confirmed_count}/{y.total_seats} seats · ₹{Number(y.package_price).toLocaleString("en-IN")}
                    </Muted>
                  </Card>
                </Pressable>
              ))
            )}

            <Text style={styles.sectionTitle}>Reviews ({detail.reviews.length})</Text>
            {detail.reviews.length === 0 ? (
              <Card>
                <Muted>No reviews yet.</Muted>
              </Card>
            ) : (
              detail.reviews.map((r) => (
                <Card key={r.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>
                      {r.rating} ★ · {r.reviewer_name}
                    </Text>
                    <Pill label={r.status} />
                  </View>
                  <Muted>{r.yatra_name} · {r.created_at.slice(0, 10)}</Muted>
                  {r.body ? <Muted>{r.body}</Muted> : null}
                  {r.removed_reason ? <Muted>Moderation reason: {r.removed_reason}</Muted> : null}
                </Card>
              ))
            )}

            <Text style={styles.sectionTitle}>Complaints ({detail.complaints.length})</Text>
            {detail.complaints.length === 0 ? (
              <Card>
                <Muted>No complaints associated with this organiser.</Muted>
              </Card>
            ) : (
              detail.complaints.map((c) => (
                <Card key={c.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>
                      {c.target_type} · by {c.created_by_name}
                    </Text>
                    <Pill label={c.status} />
                  </View>
                  <Muted>{c.body}</Muted>
                  {c.resolution ? <Muted>Resolution: {c.resolution}</Muted> : null}
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      <ReasonModal
        visible={blockModalOpen}
        title="Block organiser?"
        subtitle="Blocking immediately prevents login, creating/publishing Yatras, and managing Yatras. Existing bookings and payments are preserved."
        label="Blocking reason *"
        placeholder="State policy/safety reason for blocking this organiser..."
        confirmLabel="Block organiser"
        busy={busy}
        onCancel={() => setBlockModalOpen(false)}
        onConfirm={(reason) => void handleBlock(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 44 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  warnTitle: { fontSize: 15, fontWeight: "700", color: colors.danger },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, marginTop: 4 },
  row: { flexDirection: "row", gap: 8 },
  qrPreview: { width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.bgSoft },
  fieldLabel: { color: colors.ink, fontWeight: "600", fontSize: 14 },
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
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, flex: 1 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

