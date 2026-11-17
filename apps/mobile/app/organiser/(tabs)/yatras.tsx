import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Row = { id: string; name: string; status: string; departure_date: string; total_seats: number };

export default function OrganiserYatras() {
  const { profile } = useSession();
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    if (!profile?.organiserId) return;
    const { data } = await supabase.from("yatras").select("id, name, status, departure_date, total_seats").eq("organiser_id", profile.organiserId).order("departure_date", { ascending: false });
    setRows((data ?? []) as Row[]);
  }, [profile?.organiserId]);

  useEffect(() => { void load(); }, [load]);

  return (
    <Screen>
      <Title>Your yatras</Title>
      <Button label="New yatra" onPress={() => router.push("/organiser/yatra/edit")} />
      {rows.map((row) => (
        <Pressable key={row.id} onPress={() => router.push({ pathname: "/organiser/yatra/[id]", params: { id: row.id } })}>
          <Card>
            <Text style={{ fontWeight: "700", color: colors.ink }}>{row.name}</Text>
            <Muted>{row.status.replace(/_/g, " ")} · {row.departure_date} · {row.total_seats} seats</Muted>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
