import { useCallback, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Note = { id: string; category: string; title: string; body: string; read_at: string | null; created_at: string };

export default function NotificationsScreen() {
  const [rows, setRows] = useState<Note[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase.from("notifications").select("id, category, title, body, read_at, created_at").order("created_at", { ascending: false }).limit(80);
    setRows((data ?? []) as Note[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function markRead(id: string) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    void load();
  }

  return (
    <Screen>
      <Title>Notifications</Title>
      <Muted>Discovery, booking, and travel updates stay in the app even when push is not configured.</Muted>
      {rows.length === 0 ? <Muted>Nothing new yet.</Muted> : null}
      {rows.map((row) => (
        <Pressable key={row.id} onPress={() => void markRead(row.id)}>
          <Card>
            <Text style={{ color: colors.saffron, fontWeight: "700", textTransform: "capitalize" }}>{row.category}</Text>
            <Text style={{ fontWeight: row.read_at ? "500" : "700", color: colors.ink }}>{row.title}</Text>
            <Muted>{row.body}</Muted>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
