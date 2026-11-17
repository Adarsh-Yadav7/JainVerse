import { router } from "expo-router";
import { useState } from "react";
import { toE164India } from "@jain-yatra/shared";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";

export default function LoginScreen() {
  const [mode, setMode] = useState<"phone" | "staff">("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function continuePhone() {
    setError(null);
    const e164 = toE164India(phone);
    if (e164.replace(/\D/g, "").length < 12) {
      setError("Enter a 10-digit Indian mobile number.");
      return;
    }
    router.push({ pathname: "/otp", params: { phone: e164 } });
  }

  async function staffLogin() {
    setBusy(true);
    setError(null);
    const { error: signError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signError) {
      setError(signError.message);
      return;
    }
    router.replace("/");
  }

  return (
    <Screen>
      <Title>Jain Yatra</Title>
      <Muted>Discover a yatra, request a seat, and travel with a verified organiser.</Muted>
      <Button label={mode === "phone" ? "Organiser or admin login" : "User mobile login"} tone="ghost" onPress={() => setMode(mode === "phone" ? "staff" : "phone")} />
      {mode === "phone" ? (
        <>
          <Field label="Mobile number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="98XXXXXXXX" />
          <Button label="Continue" onPress={() => void continuePhone()} />
        </>
      ) : (
        <>
          <Muted>Organiser accounts are created by an admin. There is no organiser sign-up.</Muted>
          <Field label="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Field label="Password" secureTextEntry value={password} onChangeText={setPassword} />
          <Button label="Log in" busy={busy} onPress={() => void staffLogin()} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
