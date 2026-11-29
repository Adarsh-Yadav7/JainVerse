import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Share, Text } from "react-native";
import { Button, Card, Field, Muted, Screen, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Person = {
  booking_id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  age_years: number | null;
  home_city: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  internal_note: string | null;
  receipt_number: string | null;
};

export default function ParticipantsScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Person[]>([]);
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [threadId, setThreadId] = useState<string | null>(null);

  async function load() {
    const [data, memberIds, threadRes] = await Promise.all([
      rpc<Person[]>("list_participants", { p_yatra_id: yatraId }),
      rpc<string[]>("list_yatra_group_member_ids", { p_yatra_id: yatraId }).catch(() => [] as string[]),
      supabase.from("chat_threads").select("id").eq("yatra_id", yatraId).maybeSingle(),
    ]);
    setRows(data ?? []);
    setGroupMemberIds(memberIds ?? []);
    setThreadId((threadRes.data?.id as string | undefined) ?? null);
  }

  async function toggleGroupMember(userId: string, inGroup: boolean) {
    await rpc("manage_yatra_group_member", {
      p_yatra_id: yatraId,
      p_user_id: userId,
      p_action: inGroup ? "remove" : "add",
    });
    await load();
  }

  useEffect(() => { void load().catch(() => setRows([])); }, [yatraId]);

  const visible = rows.filter((row) => {
    const cityOk = !city || (row.home_city ?? "").toLowerCase().includes(city.toLowerCase());
    const nameOk = !query || row.full_name.toLowerCase().includes(query.toLowerCase());
    return cityOk && nameOk;
  });

  return (
    <Screen>
      <Title>Confirmed participants</Title>
      <Field label="Search" value={query} onChangeText={setQuery} />
      <Field label="City" value={city} onChangeText={setCity} />
      <Button label="Download CSV" tone="ghost" onPress={() => void Share.share({
        message: visible.map((row) => `${row.full_name},${row.phone},${row.home_city},${row.receipt_number}`).join("\n"),
      })} />
      {threadId ? <Button label="Open group" tone="ghost" onPress={() => router.push({ pathname: "/chat/[threadId]", params: { threadId } })} /> : <Muted>The group is created when the yatra is published.</Muted>}
      {visible.map((row) => {
        const inGroup = groupMemberIds.includes(row.user_id);
        return (
          <Card key={row.booking_id}>
            <Text style={{ fontWeight: "700", color: colors.ink }}>{row.full_name}</Text>
            <Muted>{row.phone} · {row.email || "No email"} · Age {row.age_years ?? "—"} · {row.home_city}</Muted>
            <Muted>Emergency: {row.emergency_contact_name || "—"} {row.emergency_contact_phone || ""}</Muted>
            <Muted>Receipt {row.receipt_number || "—"} · {inGroup ? "Added to Yatra group" : "Not in Yatra group"}</Muted>
            {row.internal_note ? <Muted>Note: {row.internal_note}</Muted> : null}
            <Button
              label={inGroup ? "Remove from group" : "Add to Yatra group"}
              tone="ghost"
              onPress={() => void toggleGroupMember(row.user_id, inGroup)}
            />
            <Button label="Add note" tone="ghost" onPress={() => { setNoteFor(row.booking_id); setNote(row.internal_note ?? ""); }} />
            <Button label="Cancel booking" tone="danger" onPress={() => void rpc("cancel_booking", { p_booking_id: row.booking_id }).then(load)} />
          </Card>
        );
      })}
      {noteFor ? (
        <>
          <Field label="Internal note" value={note} onChangeText={setNote} />
          <Button label="Save note" onPress={() => void rpc("set_participant_note", { p_booking_id: noteFor, p_note: note }).then(() => { setNoteFor(null); return load(); })} />
        </>
      ) : null}
    </Screen>
  );
}
