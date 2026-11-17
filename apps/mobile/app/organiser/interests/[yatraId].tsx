import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Share, Text } from "react-native";
import { Button, Card, Field, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Interest = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  age_years: number | null;
  home_city: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  outside_age_range: boolean;
  past_yatra_count: number;
};

export default function InterestsScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Interest[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [status, setStatus] = useState("all");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const data = await rpc<Interest[]>("list_organiser_interests", { p_yatra_id: yatraId });
    setRows(data ?? []);
  }

  useEffect(() => { void load().catch((err: Error) => setMessage(err.message)); }, [yatraId]);

  const visible = useMemo(() => {
    return rows
      .filter((row) => status === "all" || row.status === status)
      .filter((row) => !query || row.full_name.toLowerCase().includes(query.toLowerCase()))
      .filter((row) => !city || (row.home_city ?? "").toLowerCase().includes(city.toLowerCase()))
      .filter((row) => !minAge || (row.age_years ?? 0) >= Number(minAge))
      .filter((row) => !maxAge || (row.age_years ?? 999) <= Number(maxAge))
      .sort((a, b) => a.created_at < b.created_at ? 1 : -1);
  }, [rows, query, city, minAge, maxAge, status]);

  async function review(id: string, action: "approve" | "reject") {
    try {
      await rpc("review_interest", { p_interest_id: id, p_action: action, p_reason: reason });
      setMessage(action === "approve" ? "Approved. They can pay, but the seat is not reserved." : "Rejected.");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not update.");
    }
  }

  async function invite(id: string) {
    try {
      await rpc("invite_waitlisted", { p_interest_id: id });
      setMessage("Invited. They still have to pay.");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not invite.");
    }
  }

  function exportList() {
    const csv = ["name,phone,email,age,city,status,past"]
      .concat(visible.map((row) => [row.full_name, row.phone, row.email, row.age_years, row.home_city, row.status, row.past_yatra_count].join(",")))
      .join("\n");
    void Share.share({ message: csv });
  }

  return (
    <Screen>
      <Title>Interested users</Title>
      <Muted>Date of birth stays private. You see calculated age. People outside the yatra age range are flagged, and you still make the decision.</Muted>
      <Field label="Search name" value={query} onChangeText={setQuery} />
      <Field label="City contains" value={city} onChangeText={setCity} />
      <Field label="Minimum age" value={minAge} onChangeText={setMinAge} keyboardType="numeric" />
      <Field label="Maximum age" value={maxAge} onChangeText={setMaxAge} keyboardType="numeric" />
      <Field label="Rejection reason" value={reason} onChangeText={setReason} />
      <Button label="All" tone={status === "all" ? "primary" : "ghost"} onPress={() => setStatus("all")} />
      <Button label="Approved" tone="ghost" onPress={() => setStatus("approved")} />
      <Button label="Rejected" tone="ghost" onPress={() => setStatus("rejected")} />
      <Button label="Export list" tone="ghost" onPress={exportList} />
      {visible.map((row) => (
        <Card key={row.id}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{row.full_name}</Text>
          <Muted>{row.phone} · {row.email || "No email"} · Age {row.age_years ?? "—"} · {row.home_city || "No city"}</Muted>
          <Muted>Past completed yatras: {row.past_yatra_count} · Requested {row.created_at.slice(0, 10)}</Muted>
          <Pill label={row.status} />
          {row.outside_age_range ? <Muted>Outside the published age range.</Muted> : null}
          {row.status === "submitted" ? <Button label="Approve" onPress={() => void review(row.id, "approve")} /> : null}
          {row.status === "submitted" ? <Button label="Reject" tone="danger" onPress={() => void review(row.id, "reject")} /> : null}
          {row.status === "waitlisted" ? <Button label="Invite to pay" tone="ghost" onPress={() => void invite(row.id)} /> : null}
        </Card>
      ))}
      {message ? <Muted>{message}</Muted> : null}
    </Screen>
  );
}
