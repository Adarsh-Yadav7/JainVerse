import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

export default function SettingsScreen() {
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

  async function addListEntry(table: "cities" | "destinations" | "categories", value: string, clear: () => void) {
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
          ? await supabase.from("cities").insert({ name: trimmed, normalized_name: trimmed.toLowerCase() })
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
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <Title>Platform settings</Title>

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading settings…</Muted>
        </Card>
      ) : (
        <>
          <Card>
            <Field label="Support phone" value={supportPhone} onChangeText={setSupportPhone} />
            <Field label="Support email" value={supportEmail} onChangeText={setSupportEmail} autoCapitalize="none" />
            <Field label="WhatsApp" value={whatsapp} onChangeText={setWhatsapp} />
            <Field label="Default UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" />
            <Field label="Platform fee percent" value={fee} onChangeText={setFee} keyboardType="numeric" />
            <Field label="First yatras needing approval" value={firstN} onChangeText={setFirstN} keyboardType="numeric" />
            <Field label="Terms" value={terms} onChangeText={setTerms} multiline />
            <Field label="Privacy" value={privacy} onChangeText={setPrivacy} multiline />
            <Field label="Cancellation policy" value={policy} onChangeText={setPolicy} multiline />
            <Button
              label={devOtp ? "Development OTP: ON" : "Development OTP: OFF"}
              tone="ghost"
              onPress={() => setDevOtp((value) => !value)}
            />
            <Field label="Development OTP code" value={code} onChangeText={setCode} />
            <Button label="Save settings" busy={busy} onPress={() => void save()} />
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Master lists</Text>
            <Field label="Add city" value={city} onChangeText={setCity} />
            <Button
              label="Add city"
              tone="ghost"
              busy={busy}
              onPress={() => void addListEntry("cities", city, () => setCity(""))}
            />
            <Field label="Add destination" value={destination} onChangeText={setDestination} />
            <Button
              label="Add destination"
              tone="ghost"
              busy={busy}
              onPress={() => void addListEntry("destinations", destination, () => setDestination(""))}
            />
            <Field label="Add category" value={category} onChangeText={setCategory} />
            <Button
              label="Add category"
              tone="ghost"
              busy={busy}
              onPress={() => void addListEntry("categories", category, () => setCategory(""))}
            />
          </Card>

          <Muted>Turn development OTP off before travellers use a real SMS provider.</Muted>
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
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
