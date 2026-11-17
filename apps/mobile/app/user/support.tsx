import { useState } from "react";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";

export default function SupportScreen() {
  const [body, setBody] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    try {
      await rpc("submit_complaint", { p_target_type: "other", p_target_id: null, p_body: body });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    }
  }

  return (
    <Screen>
      <Title>Contact support</Title>
      <Muted>This opens a complaint the admin can resolve. It is not a public post.</Muted>
      <Field label="How can we help?" value={body} onChangeText={setBody} multiline />
      <Button label="Send" onPress={() => void send()} />
      {done ? <Muted>Sent. An admin can see it under complaints.</Muted> : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
