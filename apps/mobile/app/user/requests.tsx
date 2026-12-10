import { router } from "expo-router";
import { useEffect, useState } from "react";
import { APPROVAL_COPY } from "@jain-yatra/shared";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { HomeModalRowsSkeleton } from "@/src/features/home/UserLoader";
import { supabase } from "@/src/lib/supabase";

type Row = { id: string; status: string; yatra_id: string; rejection_reason: string | null; name?: string };

export default function RequestsScreen() {
  const { profile } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;
    void (async () => {
      setLoading(true);
      try {
        const { data } = await supabase.from("interest_requests").select("id, status, yatra_id, rejection_reason").eq("user_id", profile.userId).order("created_at", { ascending: false });
        const list = (data ?? []) as Row[];
        const ids = list.map((row) => row.yatra_id);
        const { data: yatras } = ids.length ? await supabase.from("yatras").select("id, name").in("id", ids) : { data: [] };
        const names = new Map((yatras ?? []).map((row) => [row.id as string, row.name as string]));
        setRows(list.map((row) => ({ ...row, name: names.get(row.yatra_id) })));
      } finally {
        setLoading(false);
      }
    })();
  }, [profile]);

  return (
    <Screen>
      <Title>My requests</Title>
      <Muted>{APPROVAL_COPY}</Muted>
      {loading ? <HomeModalRowsSkeleton count={3} /> : null}
      {rows.map((row) => (
        <Card key={row.id}>
          <Muted>{row.name}</Muted>
          <Muted>Status: {row.status.replace(/_/g, " ")}</Muted>
          {row.rejection_reason ? <Muted>Reason: {row.rejection_reason}</Muted> : null}
          {row.status === "approved" ? <Button label="Pay" onPress={() => router.push({ pathname: "/user/pay/[interestId]", params: { interestId: row.id } })} /> : null}
        </Card>
      ))}
    </Screen>
  );
}
