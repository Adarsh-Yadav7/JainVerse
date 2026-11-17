import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export default function OrganiserYatraScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState("Yatra");
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void supabase.from("yatras").select("name, status").eq("id", id).maybeSingle().then(({ data }) => {
      if (!data) return;
      setName(data.name as string);
      setStatus(data.status as string);
    });
  }, [id]);

  async function lifecycle(next: "registration_closed" | "cancelled" | "completed" | "draft") {
    try {
      await rpc("set_yatra_lifecycle", { p_yatra_id: id, p_status: next });
      setStatus(next);
      setMessage(`Marked ${next.replace(/_/g, " ")}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not update.");
    }
  }

  return (
    <Screen>
      <Title>{name}</Title>
      <Muted>Status: {status.replace(/_/g, " ")}</Muted>
      <Card>
        <Button label="Edit" onPress={() => router.push({ pathname: "/organiser/yatra/edit", params: { id } })} />
        <Button label="Interested users" tone="ghost" onPress={() => router.push({ pathname: "/organiser/interests/[yatraId]", params: { yatraId: id } })} />
        <Button label="Payments" tone="ghost" onPress={() => router.push({ pathname: "/organiser/payments/[yatraId]", params: { yatraId: id } })} />
        <Button label="Participants" tone="ghost" onPress={() => router.push({ pathname: "/organiser/participants/[yatraId]", params: { yatraId: id } })} />
      </Card>
      <Button label="Close registration" tone="ghost" onPress={() => void lifecycle("registration_closed")} />
      <Button label="Mark completed" tone="ghost" onPress={() => void lifecycle("completed")} />
      <Button label="Cancel yatra" tone="danger" onPress={() => void lifecycle("cancelled")} />
      <Button label="View public page" tone="ghost" onPress={() => router.push({ pathname: "/yatra/[id]", params: { id } })} />
      {message ? <Muted>{message}</Muted> : null}
    </Screen>
  );
}
