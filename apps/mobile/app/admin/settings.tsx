import { useEffect, useState } from "react";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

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
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void supabase.from("platform_settings").select("*").eq("id", 1).maybeSingle().then(({ data }) => {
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
    });
  }, []);

  async function save() {
    try {
      await rpc("admin_update_settings", {
        p_patch: {
          support_phone: supportPhone,
          support_email: supportEmail,
          support_whatsapp: whatsapp,
          terms,
          privacy,
          cancellation_policy: policy,
          commission_percent: Number(fee),
          first_yatras_require_approval: Number(firstN),
          default_upi_id: upi,
          allow_dev_otp: devOtp,
          dev_otp_code: code,
        },
      });
      setMessage("Settings saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <Screen>
      <Title>Platform settings</Title>
      <Field label="Support phone" value={supportPhone} onChangeText={setSupportPhone} />
      <Field label="Support email" value={supportEmail} onChangeText={setSupportEmail} autoCapitalize="none" />
      <Field label="WhatsApp" value={whatsapp} onChangeText={setWhatsapp} />
      <Field label="Default UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" />
      <Field label="Platform fee percent" value={fee} onChangeText={setFee} keyboardType="numeric" />
      <Field label="First yatras that need approval" value={firstN} onChangeText={setFirstN} keyboardType="numeric" />
      <Field label="Terms" value={terms} onChangeText={setTerms} multiline />
      <Field label="Privacy" value={privacy} onChangeText={setPrivacy} multiline />
      <Field label="Cancellation policy" value={policy} onChangeText={setPolicy} multiline />
      <Button label={devOtp ? "Development OTP: on" : "Development OTP: off"} tone="ghost" onPress={() => setDevOtp((value) => !value)} />
      <Field label="Development OTP code" value={code} onChangeText={setCode} />
      <Button label="Save settings" onPress={() => void save()} />
      <Title>Lists</Title>
      <Field label="Add city" value={city} onChangeText={setCity} />
      <Button label="Add city" tone="ghost" onPress={() => void supabase.from("cities").insert({ name: city.trim() }).then(() => setCity(""))} />
      <Field label="Add destination" value={destination} onChangeText={setDestination} />
      <Button label="Add destination" tone="ghost" onPress={() => void supabase.from("destinations").insert({ name: destination.trim(), is_popular: true }).then(() => setDestination(""))} />
      <Field label="Add category" value={category} onChangeText={setCategory} />
      <Button label="Add category" tone="ghost" onPress={() => void supabase.from("categories").insert({ name: category.trim() }).then(() => setCategory(""))} />
      <Muted>Turn development OTP off before travellers use a real SMS provider.</Muted>
      <ErrorText>{message}</ErrorText>
    </Screen>
  );
}
