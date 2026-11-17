import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Row = { id: string; name: string; status: string; departure_date: string; total_seats: number };

export default function AdminYatras() {
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const { data, error } = await supabase.from("yatras").select("id, name, status, departure_date, total_seats").order("created_at", { ascending: false }).limit(100);
    if (error) setMessage(error.message);
    setRows((data ?? []) as Row[]);
  }

  useEffect(() => { void load(); }, []);

  async function setStatus(id: string, status: "published" | "draft" | "cancelled") {
    try {
      await rpc("set_yatra_lifecycle", { p_yatra_id: id, p_status: status });
      setMessage(`Updated to ${status}.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not update.");
    }
  }

  return (
    <Screen>
      <Title>Yatras</Title>
      <Muted>The first few yatras from a new organiser wait here for approval. After that they can publish directly.</Muted>
      {rows.map((row) => (
        <Card key={row.id}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{row.name}</Text>
          <Muted>{row.status.replace(/_/g, " ")} · {row.departure_date} · {row.total_seats} seats</Muted>
          {row.status === "pending_review" ? <Button label="Approve and publish" onPress={() => void setStatus(row.id, "published")} /> : null}
          {row.status === "pending_review" ? <Button label="Send back to draft" tone="ghost" onPress={() => void setStatus(row.id, "draft")} /> : null}
          {row.status === "published" ? <Button label="Unpublish to draft" tone="ghost" onPress={() => void setStatus(row.id, "draft")} /> : null}
          <Button label="Cancel listing" tone="danger" onPress={() => void setStatus(row.id, "cancelled")} />
        </Card>
      ))}
      {message ? <Muted>{message}</Muted> : null}
    </Screen>
  );
}
