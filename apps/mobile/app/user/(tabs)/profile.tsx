import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import { ageYears } from "@jain-yatra/shared";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Interest = { id: string; status: string; yatra_id: string };
type Payment = { id: string; amount: number; status: string; receipt_number: string | null; created_at: string; yatra_id: string };

export default function ProfileScreen() {
  const { profile, signOut, refresh } = useSession();
  const [interests, setInterests] = useState<Interest[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [city, setCity] = useState("");
  const [support, setSupport] = useState("");

  const load = useCallback(async () => {
    if (!profile) return;
    const [interestRes, paymentRes, cityRes, settings] = await Promise.all([
      supabase.from("interest_requests").select("id, status, yatra_id").eq("user_id", profile.userId).order("created_at", { ascending: false }),
      supabase.from("payments").select("id, amount, status, receipt_number, created_at, yatra_id").eq("user_id", profile.userId).order("created_at", { ascending: false }),
      profile.homeCityId ? supabase.from("cities").select("name").eq("id", profile.homeCityId).maybeSingle() : Promise.resolve({ data: null }),
      rpc<{ support_phone?: string; support_email?: string; support_whatsapp?: string }>("get_public_settings"),
    ]);
    setInterests((interestRes.data ?? []) as Interest[]);
    setPayments((paymentRes.data ?? []) as Payment[]);
    setCity((cityRes.data as { name?: string } | null)?.name ?? "");
    setSupport([settings?.support_phone, settings?.support_email, settings?.support_whatsapp].filter(Boolean).join(" · "));
  }, [profile]);

  useEffect(() => { void load(); }, [load]);

  async function toggle(kind: "discovery" | "booking" | "travel") {
    if (!profile) return;
    const next = {
      discovery: profile.notifyDiscovery,
      booking: profile.notifyBooking,
      travel: profile.notifyTravel,
      [kind]: kind === "discovery" ? !profile.notifyDiscovery : kind === "booking" ? !profile.notifyBooking : !profile.notifyTravel,
    };
    await rpc("set_notification_prefs", { p_discovery: next.discovery, p_booking: next.booking, p_travel: next.travel });
    await refresh();
  }

  const age = ageYears(profile?.dateOfBirth);

  return (
    <Screen>
      <Title>{profile?.fullName || "Profile"}</Title>
      <Muted>{profile?.phone}</Muted>
      <Muted>{profile?.email || "No email"} · DOB {profile?.dateOfBirth} · Age {age ?? "—"} · {city}</Muted>
      <Button label="Edit profile" tone="ghost" onPress={() => router.push("/user/edit-profile")} />
      <Button label="My requests" tone="ghost" onPress={() => router.push("/user/requests")} />
      <Title>Requests</Title>
      {interests.map((item) => (
        <Card key={item.id}>
          <Text style={{ color: colors.ink, fontWeight: "700", textTransform: "capitalize" }}>{item.status.replace(/_/g, " ")}</Text>
          {item.status === "approved" ? <Button label="Pay for this seat" onPress={() => router.push({ pathname: "/user/pay/[interestId]", params: { interestId: item.id } })} /> : null}
        </Card>
      ))}
      <Title>Payments</Title>
      {payments.length === 0 ? <Muted>No payments yet.</Muted> : payments.map((item) => (
        <Card key={item.id}>
          <Text style={{ color: colors.ink }}>₹{Number(item.amount).toLocaleString("en-IN")} · {item.status}</Text>
          <Muted>{item.receipt_number ? `Receipt ${item.receipt_number}` : "No receipt"} · {item.created_at.slice(0, 10)}</Muted>
        </Card>
      ))}
      <Title>Notification preferences</Title>
      <Button label={`Discovery: ${profile?.notifyDiscovery ? "on" : "off"}`} tone="ghost" onPress={() => void toggle("discovery")} />
      <Button label={`Booking: ${profile?.notifyBooking ? "on" : "off"}`} tone="ghost" onPress={() => void toggle("booking")} />
      <Button label={`Travel: ${profile?.notifyTravel ? "on" : "off"}`} tone="ghost" onPress={() => void toggle("travel")} />
      <Title>Support</Title>
      <Muted>{support || "Support contacts appear here after an admin saves them."}</Muted>
      <Button label="Contact support" tone="ghost" onPress={() => router.push("/user/support")} />
      <Button label="Log out" tone="danger" onPress={() => void signOut().then(() => router.replace("/login"))} />
    </Screen>
  );
}
