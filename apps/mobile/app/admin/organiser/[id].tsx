import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { StorageImage } from "@/src/components/StorageImage";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminAvatar,
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminScreen,
  AdminSectionHeader,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { supabase } from "@/src/lib/supabase";
import { invoke, prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";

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

type DetailTab = "profile" | "yatras" | "reviews" | "complaints";

export default function AdminOrganiserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [tab, setTab] = useState<DetailTab>("profile");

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
  const [confirmState, setConfirmState] = useState<"block" | "unblock" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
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
    },
    [id],
  );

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
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const asset = picked.assets[0];
      const prepared = await prepareImageForUpload(asset, "qr");
      const path = `organisers/${id}/qr-${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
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

  async function toggleVerification(next: "verified" | "revoked") {
    if (!id || !detail) return;
    setBusy(true);
    setError(null);
    setMessage(null);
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

  async function handleConfirmBlockAction(reason: string) {
    if (!id || !confirmState) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const blocking = confirmState === "block";
      await rpc("admin_set_organiser_block", {
        p_id: id,
        p_blocked: blocking,
        p_reason: blocking ? reason : null,
      });
      setConfirmState(null);
      setMessage(
        blocking
          ? "Organiser blocked. Existing Yatras and bookings have been preserved."
          : "Organiser unblocked.",
      );
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update organiser status.");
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

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: org?.organiser_name ?? "Organiser details" }}
      header={
        <AdminPageHeader
          title={org?.organiser_name ?? "Organiser details"}
          subtitle={
            org
              ? `${org.city_name || "No city"} · ${
                  org.review_count > 0
                    ? `${Number(org.average_rating).toFixed(1)} ★ (${org.review_count} reviews)`
                    : "No reviews yet"
                }`
              : "Loading organiser details..."
          }
        />
      }
    >

      {loading && !detail ? (
        <AdminSkeleton variant="detail" />
      ) : !org ? (
        <AdminErrorState message={error ?? "Organiser not found."} onRetry={() => void load()} />
      ) : (
        <>
          <AdminCard>
            <View style={s.profileTop}>
              <AdminAvatar name={org.organiser_name} path={org.logo_path} size={52} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={s.badgeRow}>
                  <AdminStatusBadge label={org.verification_status} />
                  <AdminStatusBadge label={org.account_status} />
                  {org.is_featured ? <AdminStatusBadge label="Featured" tone="primary" /> : null}
                </View>
                <Text style={adminType.supporting}>
                  {detail.yatras.length} Yatras · {detail.complaints.length} complaints
                </Text>
              </View>
            </View>

            <View style={s.actionRow}>
              <View style={{ flex: 1 }}>
                {org.verification_status !== "verified" ? (
                  <AdminButton
                    label="Verify"
                    variant="secondary"
                    size="sm"
                    busy={busy}
                    onPress={() => void toggleVerification("verified")}
                  />
                ) : (
                  <AdminButton
                    label="Revoke verify"
                    variant="outline"
                    size="sm"
                    busy={busy}
                    onPress={() => void toggleVerification("revoked")}
                  />
                )}
              </View>
              <View style={{ flex: 1 }}>
                {isBlocked ? (
                  <AdminButton
                    label="Unblock"
                    variant="secondary"
                    size="sm"
                    busy={busy}
                    onPress={() => setConfirmState("unblock")}
                  />
                ) : (
                  <AdminButton
                    label="Block organiser"
                    variant="destructive"
                    size="sm"
                    busy={busy}
                    onPress={() => setConfirmState("block")}
                  />
                )}
              </View>
            </View>

            <AdminButton
              label="Send password setup link"
              variant="outline"
              size="sm"
              busy={busy}
              onPress={() => void sendSetupLink()}
            />
          </AdminCard>

          {isBlocked && org.blocked_reason ? (
            <AdminBanner
              tone="destructive"
              message={`Blocked: ${org.blocked_reason}${org.blocked_at ? ` (${org.blocked_at.slice(0, 16).replace("T", " ")})` : ""}`}
            />
          ) : null}

          <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
          <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />

          <AdminFilterBar
            value={tab}
            onChange={setTab}
            options={[
              { key: "profile", label: "Profile & UPI" },
              { key: "yatras", label: "Yatras", count: detail.yatras.length },
              { key: "reviews", label: "Reviews", count: detail.reviews.length },
              { key: "complaints", label: "Complaints", count: detail.complaints.length },
            ]}
          />

          {tab === "profile" ? (
            <AdminCard>
              <AdminSectionHeader title="Edit organiser details" />
              <AdminInput label="Organiser name *" value={name} onChangeText={setName} />
              <AdminInput label="Contact person" value={contact} onChangeText={setContact} />
              <AdminInput label="Mobile" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
              <AdminInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
              <AdminInput label="Business / Sangh name" value={business} onChangeText={setBusiness} />
              <AdminInput label="Description" value={description} onChangeText={setDescription} multiline />
              <AdminInput label="Instagram URL" value={instagram} onChangeText={setInstagram} autoCapitalize="none" />
              <AdminInput label="Website URL" value={website} onChangeText={setWebsite} autoCapitalize="none" />
              <AdminInput label="Default UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />

              {org.upi_qr_path ? (
                <StorageImage
                  path={org.upi_qr_path}
                  style={s.qrPreview}
                  contentFit="contain"
                  fallback={<Text style={adminType.supporting}>Stored QR preview unavailable.</Text>}
                />
              ) : (
                <Text style={adminType.supporting}>No payment QR uploaded yet.</Text>
              )}

              <AdminButton
                label="Upload / replace payment QR"
                variant="outline"
                busy={busy}
                onPress={() => void replaceQr()}
              />

              <AdminInput label="Admin internal notes" value={notes} onChangeText={setNotes} multiline />

              <View style={{ gap: 6 }}>
                <Text style={adminType.label}>City</Text>
                <View style={s.chipWrap}>
                  {cities.map((c) => {
                    const active = cityId === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCityId(c.id)}
                        style={[s.chip, active && s.chipActive]}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <AdminButton label="Save organiser changes" busy={busy} onPress={() => void saveProfile()} />
            </AdminCard>
          ) : null}

          {tab === "yatras" ? (
            detail.yatras.length === 0 ? (
              <AdminEmptyState
                title="No Yatras yet"
                message="Yatras created by this organiser will appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.yatras.map((y) => (
                  <Pressable
                    key={y.id}
                    onPress={() => router.push({ pathname: "/admin/yatra/[id]", params: { id: y.id } })}
                  >
                    <AdminCard>
                      <View style={s.rowBetween}>
                        <Text style={[adminType.cardHeading, { flex: 1 }]} numberOfLines={1}>
                          {y.name}
                        </Text>
                        <AdminStatusBadge label={y.is_hidden ? "hidden" : y.status} />
                      </View>
                      <Text style={adminType.supporting}>
                        {y.starting_city_name} → {y.destination_name} · {y.departure_date}
                      </Text>
                      <Text style={adminType.supporting}>
                        {y.confirmed_count}/{y.total_seats} seats · ₹{Number(y.package_price).toLocaleString("en-IN")}
                      </Text>
                    </AdminCard>
                  </Pressable>
                ))}
              </View>
            )
          ) : null}

          {tab === "reviews" ? (
            detail.reviews.length === 0 ? (
              <AdminEmptyState title="No reviews yet" message="Traveller reviews appear here." />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.reviews.map((r) => (
                  <AdminCard key={r.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>
                        {r.rating} ★ · {r.reviewer_name}
                      </Text>
                      <AdminStatusBadge label={r.status} />
                    </View>
                    <Text style={adminType.supporting}>
                      {r.yatra_name} · {r.created_at.slice(0, 10)}
                    </Text>
                    {r.body ? <Text style={adminType.body}>{r.body}</Text> : null}
                    {r.removed_reason ? (
                      <Text style={adminType.supporting}>Moderation reason: {r.removed_reason}</Text>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}

          {tab === "complaints" ? (
            detail.complaints.length === 0 ? (
              <AdminEmptyState
                title="No complaints"
                message="No complaints are associated with this organiser."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.complaints.map((c) => (
                  <AdminCard key={c.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1, textTransform: "capitalize" }]}>
                        {c.target_type} · by {c.created_by_name}
                      </Text>
                      <AdminStatusBadge label={c.status} />
                    </View>
                    <Text style={adminType.body}>{c.body}</Text>
                    {c.resolution ? (
                      <Text style={adminType.supporting}>Resolution: {c.resolution}</Text>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}
        </>
      )}

      <AdminConfirmationDialog
        visible={Boolean(confirmState)}
        title={confirmState === "block" ? "Block organiser?" : "Unblock organiser?"}
        subtitle={
          confirmState === "block"
            ? "Blocking immediately prevents login, creating/publishing Yatras, and managing Yatras. Existing bookings and payments are preserved."
            : `Restore account access for ${org?.organiser_name ?? "this organiser"}?`
        }
        confirmLabel={confirmState === "block" ? "Block organiser" : "Unblock"}
        tone={confirmState === "block" ? "destructive" : "primary"}
        withReason={confirmState === "block"}
        reasonRequired={confirmState === "block"}
        reasonLabel="Blocking reason *"
        reasonPlaceholder="State policy/safety reason..."
        busy={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={(reason) => void handleConfirmBlockAction(reason)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  profileTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actionRow: { flexDirection: "row", gap: 8 },
  qrPreview: {
    width: "100%",
    height: 170,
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
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});
