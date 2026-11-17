import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { APPROVAL_COPY } from "@jain-yatra/shared";
import { Button, Card, ErrorText, Muted, Screen, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { rpc } from "@/src/services/api";

type Instructions = {
  yatra_name: string;
  amount: number;
  upi_id: string | null;
  qr_path: string | null;
  status: string;
  confirmed_count: number;
  total_seats: number;
  seats_remaining: number;
};

type PayResult = { result: string; receipt_number?: string; payment_id?: string; refund_required?: boolean };

export default function PayScreen() {
  const { interestId } = useLocalSearchParams<{ interestId: string }>();
  const [info, setInfo] = useState<Instructions | null>(null);
  const [result, setResult] = useState<PayResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [idempotency] = useState(() => `qr-${interestId}-${Date.now()}`);

  async function load() {
    const data = await rpc<Instructions>("get_payment_instructions", { p_interest_id: interestId });
    setInfo(data);
  }

  useEffect(() => { void load().catch((err: Error) => setError(err.message)); }, [interestId]);

  async function confirmPaid() {
    setBusy(true);
    setError(null);
    try {
      const response = await rpc<PayResult>("confirm_qr_payment", {
        p_interest_id: interestId,
        p_idempotency_key: idempotency,
      });
      setResult(response);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  const qr = mediaUrl(info?.qr_path);
  const canPay = info?.status === "approved" && (info.seats_remaining ?? 0) > 0;

  return (
    <Screen>
      <Title>Pay by QR</Title>
      <Muted>{APPROVAL_COPY}</Muted>
      {info ? (
        <Card>
          <Muted>{info.yatra_name}</Muted>
          <Muted>Amount ₹{Number(info.amount).toLocaleString("en-IN")}</Muted>
          <Muted>{info.confirmed_count}/{info.total_seats} confirmed · {info.seats_remaining} left</Muted>
          <Muted>UPI: {info.upi_id || "The organiser has not added a UPI ID yet."}</Muted>
          {qr ? <Image source={{ uri: qr }} style={{ height: 220, borderRadius: 12 }} contentFit="contain" /> : <Muted>No QR image has been uploaded yet. You can still pay the UPI ID and then confirm.</Muted>}
        </Card>
      ) : null}
      {canPay ? <Button label="I have paid" busy={busy} onPress={() => void confirmPaid()} /> : null}
      {info?.status === "waitlisted" ? <Muted>This yatra is full. You are waitlisted. The organiser must invite you before you can pay. A waitlisted person is never confirmed automatically.</Muted> : null}
      {info?.status === "confirmed" || result?.result === "confirmed" ? <Muted>Booking confirmed. Receipt {result?.receipt_number ?? "is saved in your profile"}.</Muted> : null}
      {result?.result === "waitlisted" ? <Muted>The last seat was taken before your confirmation. You are waitlisted and no booking was created.</Muted> : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
