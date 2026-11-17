import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { invoke, rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Organiser = {
  id: string;
  organiser_name: string;
  email: string | null;
  mobile: string | null;
  verification_status: string;
  account_status: string;
  is_featured: boolean;
  admin_notes: string | null;
};

export default function AdminOrganisers() {
  const [rows, setRows] = useState<Organiser[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const data = await rpc<Organiser[]>("admin_list_organisers");
    setRows(data ?? []);
  }

  useEffect(() => { void load().catch((err: Error) => setMessage(err.message)); }, []);

  async function update(row: Organiser, patch: Partial<Organiser>) {
    await rpc("admin_update_organiser", {
      p_id: row.id,
      p_verification: patch.verification_status ?? row.verification_status,
      p_account_status: patch.account_status ?? row.account_status,
      p_featured: patch.is_featured ?? row.is_featured,
      p_notes: row.admin_notes,
    });
    await load();
  }

  async function reset(id: string) {
    try {
      const result = await invoke<{ temporary_password: string; email: string }>("create-organiser", { action: "reset", organiser_id: id });
      setMessage(`New password for ${result.email}: ${result.temporary_password}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not reset access. Deploy the create-organiser function first.");
    }
  }

  return (
    <Screen>
      <Title>Organisers</Title>
      <Button label="Create organiser" onPress={() => router.push("/admin/organiser-form")} />
      {rows.map((row) => (
        <Card key={row.id}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{row.organiser_name}</Text>
          <Muted>{row.email} · {row.mobile}</Muted>
          <Muted>{row.verification_status} · {row.account_status}</Muted>
          <Button label="Verify" tone="ghost" onPress={() => void update(row, { verification_status: "verified" })} />
          <Button label="Revoke verification" tone="ghost" onPress={() => void update(row, { verification_status: "revoked" })} />
          <Button label={row.account_status === "active" ? "Suspend" : "Activate"} tone="ghost" onPress={() => void update(row, { account_status: row.account_status === "active" ? "suspended" : "active" })} />
          <Button label={row.is_featured ? "Unfeature" : "Feature"} tone="ghost" onPress={() => void update(row, { is_featured: !row.is_featured })} />
          <Button label="Reset password" tone="ghost" onPress={() => void reset(row.id)} />
        </Card>
      ))}
      {message ? <Muted>{message}</Muted> : null}
    </Screen>
  );
}
