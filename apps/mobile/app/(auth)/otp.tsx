import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { invoke, rpc } from "@/src/services/api";

export default function OtpScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [devHint, setDevHint] = useState(false);

  useEffect(() => {
    void rpc<{ allow_dev_otp?: boolean }>("get_public_settings").then((settings) => {
      setDevHint(Boolean(settings?.allow_dev_otp));
    }).catch(() => setDevHint(false));
  }, []);

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const session = await invoke<{ access_token: string; refresh_token: string }>("dev-phone-signin", {
        phone,
        otp: otp.trim(),
      });
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (sessionError) throw new Error(sessionError.message);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>Verify mobile</Title>
      <Muted>Code for {phone}. SMS is not billed in this build. If development sign-in is on, use the admin’s code. The seeded code is 123456 until it is changed.</Muted>
      {devHint ? <Muted>Development OTP is enabled on this project.</Muted> : <Muted>Development OTP is off. Deploy Firebase phone sign-in before travellers can log in.</Muted>}
      <Field label="One-time code" keyboardType="number-pad" value={otp} onChangeText={setOtp} />
      <Button label="Verify" busy={busy} onPress={() => void verify()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
