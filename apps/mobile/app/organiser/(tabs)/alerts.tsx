import { useEffect, useState } from "react";
import { Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";

type Note = { id: string; title: string; body: string; category: string };

export default function OrganiserAlerts() {
  const [rows, setRows] = useState<Note[]>([]);
  useEffect(() => {
    void supabase.from("notifications").select("id, title, body, category").order("created_at", { ascending: false }).limit(50).then(({ data }) => {
      setRows((data ?? []) as Note[]);
    });
  }, []);
  return (
    <Screen>
      <Title>Alerts</Title>
      <Muted>New interest, payments, cancellations, and admin messages land here.</Muted>
      {rows.map((row) => <Card key={row.id}><Muted>{row.category}</Muted><Muted>{row.title}</Muted><Muted>{row.body}</Muted></Card>)}
    </Screen>
  );
}
