import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { AdminErrorState, AdminSkeleton } from "@/src/admin/components/AdminFeedback";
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
import { adminColors, adminType } from "@/src/admin/theme";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export default function AdminSettingsScreen() {
  const { profile, signOut } = useSession();

  const [supportPhone, setSupportPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [terms, setTerms] = useState("");
  const [privacy, setPrivacy] = useState("");
  const [policy, setPolicy] = useState("");
  const [fee, setFee] = useState("0");
  const [firstN, setFirstN] = useState("3");
  const [upi, setUpi] = useState("");
  const [devOtp, setDevOtp] = useState(true);
  const [code, setCode] = useState("");

  const [city, setCity] = useState("");
  const [destination, setDestination] = useState("");
  const [category, setCategory] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("platform_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (qErr) throw qErr;
      if (!data) return;
      setSupportPhone((data.support_phone as string | null) ?? "");
      setSupportEmail((data.support_email as string | null) ?? "");
      setWhatsapp((data.support_whatsapp as string | null) ?? "");
      setTerms((data.terms as string | null) ?? "");
      setPrivacy((data.privacy as string | null) ?? "");
      setPolicy((data.cancellation_policy as string | null) ?? "");
      setFee(String(data.commission_percent ?? 0));
      setFirstN(String(data.first_yatras_require_approval ?? 3));
      setUpi((data.default_upi_id as string | null) ?? "");
      setDevOtp(Boolean(data.allow_dev_otp));
      setCode((data.dev_otp_code as string | null) ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load platform settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      await rpc("admin_update_settings", {
        p_patch: {
          support_phone: supportPhone.trim(),
          support_email: supportEmail.trim(),
          support_whatsapp: whatsapp.trim(),
          terms: terms.trim(),
          privacy: privacy.trim(),
          cancellation_policy: policy.trim(),
          commission_percent: Number(fee) || 0,
          first_yatras_require_approval: Number(firstN) || 0,
          default_upi_id: upi.trim(),
          allow_dev_otp: devOtp,
          dev_otp_code: code.trim(),
        },
      });
      setStatusMessage("Platform settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  async function addListEntry(
    table: "cities" | "destinations" | "categories",
    value: string,
    clear: () => void,
  ) {
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Enter a name before adding.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const { error: insErr } =
        table === "cities"
          ? await supabase
              .from("cities")
              .insert({ name: trimmed, normalized_name: trimmed.toLowerCase() })
          : table === "destinations"
            ? await supabase.from("destinations").insert({ name: trimmed, is_popular: true })
            : await supabase.from("categories").insert({ name: trimmed });
      if (insErr) throw insErr;
      clear();
      setStatusMessage(`Added "${trimmed}" to ${table}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not add to ${table}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminScreen
      topBar={{ title: "Platform settings" }}
      header={
        <AdminPageHeader
          title="Platform settings"
          subtitle="Support contacts, platform fees, legal policies, master lists & OTP controls."
        />
      }
    >

      <AdminBanner
        tone="success"
        message={statusMessage}
        onDismiss={() => setStatusMessage(null)}
      />
      {error && !loading ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      <AdminSectionHeader title="Admin account & security" />
      <AdminCard variant="tinted">
        <View style={s.accountRow}>
          <AdminAvatar name={profile?.fullName || "Admin"} path={profile?.photoPath} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={adminType.cardHeading} numberOfLines={1}>
              {profile?.fullName || "JainVerse Admin"}
            </Text>
            <Text style={adminType.supporting} numberOfLines={1}>
              {profile?.email || profile?.phone || "Authorised administrator"}
            </Text>
          </View>
          <AdminStatusBadge label="Admin" tone="primary" />
        </View>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <AdminButton
              label="Audit logs"
              variant="outline"
              size="sm"
              onPress={() => router.push("/admin/audit-logs")}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AdminButton
              label="Log out"
              variant="destructive"
              size="sm"
              onPress={() => void signOut().then(() => router.replace("/login"))}
            />
          </View>
        </View>
      </AdminCard>

      {loading ? (
        <AdminSkeleton rows={4} />
      ) : error && !supportEmail && !supportPhone && !terms ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <AdminSectionHeader title="Support information" />
          <AdminCard>
            <AdminInput
              label="Support phone"
              value={supportPhone}
              onChangeText={setSupportPhone}
              keyboardType="phone-pad"
            />
            <AdminInput
              label="Support email"
              value={supportEmail}
              onChangeText={setSupportEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <AdminInput
              label="WhatsApp"
              value={whatsapp}
              onChangeText={setWhatsapp}
              keyboardType="phone-pad"
            />
          </AdminCard>

          <AdminSectionHeader title="Fees & platform configuration" />
          <AdminCard>
            <AdminInput
              label="Default UPI ID"
              value={upi}
              onChangeText={setUpi}
              autoCapitalize="none"
            />
            <AdminInput
              label="Platform fee percent"
              value={fee}
              onChangeText={setFee}
              keyboardType="numeric"
            />
            <AdminInput
              label="First Yatras needing approval"
              value={firstN}
              onChangeText={setFirstN}
              keyboardType="numeric"
            />
          </AdminCard>

          <AdminSectionHeader title="Policies" />
          <AdminCard>
            <AdminInput label="Terms" value={terms} onChangeText={setTerms} multiline />
            <AdminInput label="Privacy policy" value={privacy} onChangeText={setPrivacy} multiline />
            <AdminInput
              label="Cancellation policy"
              value={policy}
              onChangeText={setPolicy}
              multiline
            />
          </AdminCard>

          <AdminSectionHeader title="OTP / development configuration" />
          <AdminCard>
            <View style={s.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={adminType.cardHeading}>Development OTP</Text>
                <Text style={adminType.supporting}>
                  Turn development OTP off before travellers use a live SMS provider.
                </Text>
              </View>
              <Switch
                value={devOtp}
                onValueChange={setDevOtp}
                trackColor={{ false: adminColors.borderStrong, true: adminColors.primary }}
                thumbColor={adminColors.primaryForeground}
              />
            </View>
            <AdminInput
              label="Development OTP code"
              value={code}
              onChangeText={setCode}
              editable={devOtp}
            />
          </AdminCard>

          <AdminButton label="Save all settings" busy={busy} onPress={() => void save()} />

          <AdminSectionHeader title="Master lists" subtitle="Add cities, destinations & categories" />
          <AdminCard>
            <AdminInput label="City name" value={city} onChangeText={setCity} placeholder="e.g. Palitana" />
            <AdminButton
              label="Add city"
              variant="outline"
              size="sm"
              busy={busy}
              onPress={() => void addListEntry("cities", city, () => setCity(""))}
            />
            <AdminInput
              label="Destination name"
              value={destination}
              onChangeText={setDestination}
              placeholder="e.g. Shri Shatrunjay Tirth"
            />
            <AdminButton
              label="Add destination"
              variant="outline"
              size="sm"
              busy={busy}
              onPress={() => void addListEntry("destinations", destination, () => setDestination(""))}
            />
            <AdminInput
              label="Category name"
              value={category}
              onChangeText={setCategory}
              placeholder="e.g. Chovihar Sangh"
            />
            <AdminButton
              label="Add category"
              variant="outline"
              size="sm"
              busy={busy}
              onPress={() => void addListEntry("categories", category, () => setCategory(""))}
            />
          </AdminCard>
        </>
      )}
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  accountRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  row: { flexDirection: "row", gap: 8 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
