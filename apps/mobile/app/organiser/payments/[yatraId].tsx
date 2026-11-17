import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Share } from "react-native";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

type Payment = {
  id: string;
  full_name: string;
  amount: number;
  status: string;
  provider: string;
  receipt_number: string | null;
  refund_requested: boolean;
  note: string | null;
  created_at: string;
};

export default function PaymentsScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Payment[]>([]);
  const [seats, setSeats] = useState("");
  const [filter, setFilter] = useState<"all" | "successful" | "failed" | "pending">("all");

  async function load() {
    const [payments, yatra] = await Promise.all([
      rpc<Payment[]>("list_yatra_payments", { p_yatra_id: yatraId }),
      supabase.from("yatra_cards").select("confirmed_count, total_seats, seats_remaining, package_price").eq("id", yatraId).maybeSingle(),
    ]);
    setRows(payments ?? []);
    if (yatra.data) {
      const row = yatra.data as { confirmed_count: number; total_seats: number; seats_remaining: number };
      setSeats(`${row.confirmed_count} / ${row.total_seats} confirmed · ${row.seats_remaining} seats remaining`);
    }
  }

  useEffect(() => { void load(); }, [yatraId]);

  const visible = rows.filter((row) => filter === "all" || row.status === filter);
  const collected = rows.filter((row) => row.status === "successful").reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <Screen>
      <Title>Payments</Title>
      <Muted>{seats}</Muted>
      <Muted>Collected ₹{collected.toLocaleString("en-IN")} through QR confirmation. A future card gateway can call the same seat allocator.</Muted>
      <Button label="All" tone="ghost" onPress={() => setFilter("all")} />
      <Button label="Successful" tone="ghost" onPress={() => setFilter("successful")} />
      <Button label="Failed" tone="ghost" onPress={() => setFilter("failed")} />
      <Button label="Pending" tone="ghost" onPress={() => setFilter("pending")} />
      <Button label="Download report" tone="ghost" onPress={() => void Share.share({
        message: visible.map((row) => `${row.created_at},${row.full_name},${row.amount},${row.status},${row.receipt_number ?? ""}`).join("\n"),
      })} />
      {visible.map((row) => (
        <Card key={row.id}>
          <Muted>{row.full_name} · ₹{Number(row.amount).toLocaleString("en-IN")} · {row.status} · {row.provider}</Muted>
          <Muted>{row.receipt_number ? `Receipt ${row.receipt_number}` : "No receipt"} {row.refund_requested ? "· Refund requested" : ""}</Muted>
          {row.note ? <Muted>{row.note}</Muted> : null}
          {row.refund_requested ? <Button label="Mark refunded" tone="ghost" onPress={() => void rpc("mark_refunded", { p_payment_id: row.id, p_partial: false }).then(load)} /> : null}
        </Card>
      ))}
    </Screen>
  );
}
