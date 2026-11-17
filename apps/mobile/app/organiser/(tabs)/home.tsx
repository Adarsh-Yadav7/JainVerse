import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";

type Stats = Record<string, number>;

export default function OrganiserHome() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void rpc<Stats>("organiser_dashboard").then(setStats).catch((err: Error) => setError(err.message));
  }, []);

  const lines: [string, string][] = stats ? [
    ["Yatras organised", String(stats.yatras)],
    ["Upcoming", String(stats.upcoming)],
    ["Completed", String(stats.completed)],
    ["Interested users", String(stats.interested)],
    ["Approved", String(stats.approved)],
    ["Confirmed bookings", String(stats.confirmed)],
    ["Seats still open", String(stats.seats_remaining)],
    ["Amount collected", `₹${Number(stats.collected).toLocaleString("en-IN")}`],
    ["Refunds pending", String(stats.refunds_pending)],
  ] : [];

  return (
    <Screen>
      <Title>Organiser</Title>
      <Muted>Approval does not reserve a seat. The first confirmed payments fill the yatra.</Muted>
      {error ? <Muted>{error}</Muted> : null}
      {lines.map(([label, value]) => (
        <Card key={label}><Muted>{label}</Muted><Title>{value}</Title></Card>
      ))}
      <Button label="Create a yatra" onPress={() => router.push("/organiser/yatra/edit")} />
    </Screen>
  );
}
