import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button, Card, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

type Message = {
  id: string;
  body: string;
  sender_id: string;
  is_pinned: boolean;
  is_announcement: boolean;
  created_at: string;
  attachment_path: string | null;
};

export default function ChatScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const { profile } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [{ data: rows }, { data: people }, { data: me }] = await Promise.all([
      supabase.from("chat_messages").select("id, body, sender_id, is_pinned, is_announcement, created_at, attachment_path").eq("thread_id", threadId).order("created_at"),
      supabase.from("chat_members").select("user_id").eq("thread_id", threadId),
      supabase.from("chat_members").select("member_role").eq("thread_id", threadId).eq("user_id", profile?.userId ?? "").maybeSingle(),
    ]);
    setMessages((rows ?? []) as Message[]);
    setMembers((people ?? []).map((row) => row.user_id as string));
    setIsAdmin(me?.member_role === "admin");
  }

  useEffect(() => {
    void load();
    const channel = supabase.channel(`chat-${threadId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `thread_id=eq.${threadId}` }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [threadId]);

  async function send(announcement = false) {
    if (!profile || !text.trim()) return;
    const { error: insertError } = await supabase.from("chat_messages").insert({
      thread_id: threadId,
      sender_id: profile.userId,
      body: text.trim(),
      is_announcement: announcement && isAdmin,
    });
    if (insertError) setError(insertError.message);
    else setText("");
    void load();
  }

  async function attach() {
    if (!profile) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (picked.canceled || !picked.assets[0]) return;
    const path = `${threadId}/${Date.now()}.jpg`;
    await uploadImage("chat-files", path, picked.assets[0].uri);
    await supabase.from("chat_messages").insert({
      thread_id: threadId,
      sender_id: profile.userId,
      body: "Shared a file",
      attachment_path: path,
    });
    void load();
  }

  async function pin(id: string, pinned: boolean) {
    await supabase.from("chat_messages").update({ is_pinned: !pinned }).eq("id", id);
    void load();
  }

  async function report(id: string) {
    if (!profile) return;
    await supabase.from("chat_reports").insert({ message_id: id, reporter_id: profile.userId, reason: "Reported from the yatra group" });
    setError("Report sent to the admin.");
  }

  const pinned = messages.filter((message) => message.is_pinned);

  return (
    <Screen>
      <Title>Yatra group</Title>
      <Muted>{members.length} participants. Interested or approved travellers cannot see this chat.</Muted>
      {pinned.map((message) => <Card key={message.id}><Muted>Pinned: {message.body}</Muted></Card>)}
      {messages.map((message) => (
        <Card key={message.id}>
          <Text style={{ color: colors.ink, fontWeight: message.is_announcement ? "700" : "400" }}>{message.is_announcement ? "Announcement · " : ""}{message.body}</Text>
          {message.attachment_path ? <Muted>Attachment saved in the group files.</Muted> : null}
          {isAdmin ? <Button label={message.is_pinned ? "Unpin" : "Pin"} tone="ghost" onPress={() => void pin(message.id, message.is_pinned)} /> : null}
          <Button label="Report" tone="ghost" onPress={() => void report(message.id)} />
        </Card>
      ))}
      <Field label="Message" value={text} onChangeText={setText} />
      <Button label="Send" onPress={() => void send(false)} />
      {isAdmin ? <Button label="Send announcement" tone="ghost" onPress={() => void send(true)} /> : null}
      <Button label="Share image" tone="ghost" onPress={() => void attach()} />
      {error ? <Muted>{error}</Muted> : null}
    </Screen>
  );
}
