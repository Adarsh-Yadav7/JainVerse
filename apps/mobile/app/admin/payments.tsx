import { useEffect, useState } from "react";
import { Share } from "react-native";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";

type Row = { id: string; amount: number; status: string; provider: string; receipt_number: string | null; created_at: string; yatra_id: string };

export default function AdminPayments() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    void supabase.from("payments").select("id, amount, status, provider, receipt_number, created_at, yatra_id").order("created_at", { ascending: false }).limit(200).then(({ data }) => {
      setRows((data ?? []) as Row[]);
    });
  }, []);
  const collected = rows.filter((row) => row.status === "successful").reduce((sum, row) => sum + Number(row.amount), 0);
  return (
    <Screen>
      <Title>Payments</Title>
      <Muted>Successful QR collections: ₹{collected.toLocaleString("en-IN")}. Provider stays `qr` until a gateway is added.</Muted>
      <Button label="Export" tone="ghost" onPress={() => void Share.share({ message: rows.map((row) => `${row.created_at},${row.amount},${row.status},${row.provider},${row.receipt_number ?? ""}`).join("\n") })} />
      {rows.map((row) => (
        <Card key={row.id}><Muted>₹{Number(row.amount).toLocaleString("en-IN")} · {row.status} · {row.provider} · {row.receipt_number || "no receipt"}</Muted></Card>
      ))}
    </Screen>
  );
}
