import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import { Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Row = { threadId: string; name: string; role: string };

export default function ChatsScreen() {
  const { profile } = useSession();
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data: members } = await supabase.from("chat_members").select("thread_id, member_role").eq("user_id", profile.userId);
    const threadIds = (members ?? []).map((row) => row.thread_id as string);
    if (!threadIds.length) {
      setRows([]);
      return;
    }
    const { data: threads } = await supabase.from("chat_threads").select("id, yatra_id").in("id", threadIds);
    const yatraIds = (threads ?? []).map((row) => row.yatra_id as string);
    const { data: yatras } = await supabase.from("yatras").select("id, name").in("id", yatraIds);
    const names = new Map((yatras ?? []).map((row) => [row.id as string, row.name as string]));
    const roles = new Map((members ?? []).map((row) => [row.thread_id as string, row.member_role as string]));
    setRows((threads ?? []).map((row) => ({
      threadId: row.id as string,
      name: names.get(row.yatra_id as string) ?? "Yatra group",
      role: roles.get(row.id as string) ?? "member",
    })));
  }, [profile]);

  useEffect(() => { void load(); }, [load]);

  return (
    <Screen>
      <Title>Chats</Title>
      <Muted>Only confirmed participants and the organiser can open a yatra group.</Muted>
      {rows.length === 0 ? <Muted>You will see a group here after a booking is confirmed.</Muted> : null}
      {rows.map((row) => (
        <Pressable key={row.threadId} onPress={() => router.push({ pathname: "/chat/[threadId]", params: { threadId: row.threadId } })}>
          <Card>
            <Text style={{ fontWeight: "700", color: colors.ink }}>{row.name}</Text>
            <Muted>{row.role === "admin" ? "You manage this group" : "Participant"}</Muted>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
