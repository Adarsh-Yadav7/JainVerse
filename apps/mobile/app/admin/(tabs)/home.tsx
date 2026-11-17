import { useEffect, useState } from "react";
import { Card, Muted, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";

export default function AdminHome() {
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void rpc<Record<string, number>>("admin_dashboard").then(setStats).catch((err: Error) => setError(err.message));
  }, []);
  const lines: [string, string][] = stats ? [
    ["Registered users", String(stats.users)],
    ["Active users", String(stats.active_users)],
    ["Organisers", String(stats.organisers)],
    ["Published yatras", String(stats.published)],
    ["Upcoming yatras", String(stats.upcoming)],
    ["Completed yatras", String(stats.completed)],
    ["Bookings", String(stats.bookings)],
    ["Successful payments", String(stats.payments)],
    ["Collected", `₹${Number(stats.collected).toLocaleString("en-IN")}`],
    ["Platform revenue", `₹${Number(stats.platform_revenue).toLocaleString("en-IN")}`],
    ["Cancellations", String(stats.cancellations)],
    ["Refunds", String(stats.refunds)],
  ] : [];
  return (
    <Screen>
      <Title>Platform</Title>
      <Muted>Only an admin can create organiser accounts.</Muted>
      {error ? <Muted>{error}</Muted> : null}
      {lines.map(([label, value]) => <Card key={label}><Muted>{label}</Muted><Title>{value}</Title></Card>)}
    </Screen>
  );
}
