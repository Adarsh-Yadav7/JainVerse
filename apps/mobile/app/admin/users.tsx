import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, Card, Field, Muted, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type UserRow = { id: string; full_name: string; phone: string | null; is_active: boolean; created_at: string; home_city: string | null; age_years: number | null };

export default function AdminUsers() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");

  async function load() {
    setRows((await rpc<UserRow[]>("admin_list_users")) ?? []);
  }
  useEffect(() => { void load(); }, []);

  const visible = rows.filter((row) => {
    const text = `${row.full_name} ${row.phone ?? ""}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (!city || (row.home_city ?? "").toLowerCase().includes(city.toLowerCase()));
  });

  return (
    <Screen>
      <Title>Users</Title>
      <Field label="Name or mobile" value={query} onChangeText={setQuery} />
      <Field label="City" value={city} onChangeText={setCity} />
      {visible.map((row) => (
        <Card key={row.id}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{row.full_name || "Unnamed"}</Text>
          <Muted>{row.phone} · {row.home_city || "No city"} · Age {row.age_years ?? "—"} · Joined {row.created_at.slice(0, 10)}</Muted>
          <Muted>{row.is_active ? "Active" : "Suspended"}</Muted>
          <Button label={row.is_active ? "Suspend" : "Restore"} tone={row.is_active ? "danger" : "ghost"} onPress={() => void rpc("admin_set_user_active", { p_user_id: row.id, p_active: !row.is_active }).then(load)} />
        </Card>
      ))}
    </Screen>
  );
}
