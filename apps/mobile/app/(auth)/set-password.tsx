import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

function parseTokensFromUrl(url: string | null): {
  accessToken?: string;
  refreshToken?: string;
  tokenHash?: string;
} {
  if (!url) return {};
  const fragmentIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  const rawParts: string[] = [];
  if (queryIndex !== -1) {
    rawParts.push(url.slice(queryIndex + 1, fragmentIndex !== -1 ? fragmentIndex : undefined));
  }
  if (fragmentIndex !== -1) {
    rawParts.push(url.slice(fragmentIndex + 1));
  }
  const params = new URLSearchParams(rawParts.join("&"));
  return {
    accessToken: params.get("access_token") ?? undefined,
    refreshToken: params.get("refresh_token") ?? undefined,
    tokenHash: params.get("token_hash") ?? undefined,
  };
}

export default function SetPasswordScreen() {
  const { refresh } = useSession();
  const params = useLocalSearchParams<{
    access_token?: string;
    refresh_token?: string;
    token_hash?: string;
  }>();
  const incomingUrl = Linking.useURL();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const fromUrl = parseTokensFromUrl(incomingUrl);
      const accessToken = params.access_token ?? fromUrl.accessToken;
      const refreshToken = params.refresh_token ?? fromUrl.refreshToken;
      const tokenHash = params.token_hash ?? fromUrl.tokenHash;

      try {
        if (accessToken && refreshToken) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr) throw sessErr;
          setSessionReady(true);
          return;
        }
        if (tokenHash) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (otpErr) throw otpErr;
          setSessionReady(true);
          return;
        }
        const { data } = await supabase.auth.getSession();
        setSessionReady(Boolean(data.session));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Invalid or expired setup link.");
      }
    })();
  }, [incomingUrl, params.access_token, params.refresh_token, params.token_hash]);

  async function savePassword() {
    setError(null);
    setStatusMessage(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw updErr;
      await refresh();
      setStatusMessage("Password updated. Redirecting…");
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Pressable onPress={() => router.replace("/login")} style={styles.backBtn} hitSlop={8}>
        <Text style={styles.backText}>← Back to login</Text>
      </Pressable>

      <Title>Set password</Title>
      <Muted>
        Choose a strong password (at least 8 characters) for your JainVerse organiser or admin account.
      </Muted>

      {!sessionReady ? (
        <Card>
          <Muted>
            Open this screen using the one-time setup link shared by your JainVerse Admin, or sign in first.
          </Muted>
        </Card>
      ) : (
        <Card>
          <Field label="New password" secureTextEntry value={password} onChangeText={setPassword} />
          <Field label="Confirm password" secureTextEntry value={confirm} onChangeText={setConfirm} />
          <Button label="Save password & continue" busy={busy} onPress={() => void savePassword()} />
        </Card>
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
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

