import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  Info,
  MapPin,
  Megaphone,
  MessagesSquare,
  Pin,
  Plus,
  Send,
  ShieldAlert,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { formatYatraDateRange } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  fetchPublicParticipantsMap,
  initialsForName,
  markThreadRead,
  type GroupMemberDisplay,
} from "@/src/features/chat/chatHelpers";
import {
  ChatMessageBubble,
  type ChatMessageItem,
} from "@/src/features/chat/components/ChatMessageBubble";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, uploadImage } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type ThreadYatraMeta = {
  yatraId: string;
  yatraName: string;
  coverPath: string | null;
  routeLabel: string;
  departureDate: string;
  returnDate: string;
  status: string;
  organiserId: string | null;
  organiserName: string;
  organiserVerified: boolean;
};

function formatChatDateDivider(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === todayStr) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function extractChatError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    const e = err as { message: string; details?: string | null; hint?: string | null };
    return [e.message, e.details, e.hint].filter(Boolean).join(" — ") || fallback;
  }
  return fallback;
}

export default function ChatScreen() {
  const { threadId: rawThreadId } = useLocalSearchParams<{ threadId: string | string[] }>();
  const threadId = Array.isArray(rawThreadId) ? rawThreadId[0] : rawThreadId;
  const { profile } = useSession();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [yatraMeta, setYatraMeta] = useState<ThreadYatraMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [members, setMembers] = useState<GroupMemberDisplay[]>([]);
  const [participantMap, setParticipantMap] = useState<Map<string, GroupMemberDisplay>>(new Map());
  const [signedImages, setSignedImages] = useState<Record<string, string>>({});
  const [isGroupAdmin, setIsGroupAdmin] = useState(false);

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{
    uri: string;
    base64?: string | null;
    ext: "jpg" | "png" | "webp";
    caption: string;
  } | null>(null);
  const [sendAnnouncementMode, setSendAnnouncementMode] = useState(false);

  const [infoOpen, setInfoOpen] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const listRef = useRef<FlatList<ChatMessageItem>>(null);
  const signedCacheRef = useRef<Record<string, string>>({});

  function goBackToChats() {
    if (router.canGoBack()) {
      router.back();
    } else if (profile?.role === "organiser") {
      router.replace("/organiser/chats");
    } else {
      router.replace("/user/chats");
    }
  }

  const resolveSignedAttachments = useCallback(async (rows: ChatMessageItem[]) => {
    const missingPaths = Array.from(
      new Set(
        rows
          .map((r) => r.attachment_path)
          .filter((p): p is string => Boolean(p) && !signedCacheRef.current[p!]),
      ),
    );
    if (missingPaths.length === 0) return;

    const { data } = await supabase.storage
      .from("chat-files")
      .createSignedUrls(missingPaths, 3600);

    if (data && data.length > 0) {
      const next = { ...signedCacheRef.current };
      for (const entry of data) {
        if (entry.path && entry.signedUrl) {
          next[entry.path] = entry.signedUrl;
        }
      }
      signedCacheRef.current = next;
      setSignedImages(next);
    }
  }, []);

  const load = useCallback(async () => {
    if (!threadId || !profile?.userId) return;
    setError(null);

    try {
      const { data: myMembership, error: meErr } = await supabase
        .from("chat_members")
        .select("member_role")
        .eq("thread_id", threadId)
        .eq("user_id", profile.userId)
        .maybeSingle();

      if (meErr) throw meErr;

      if (!myMembership) {
        setAuthorized(false);
        setMessages([]);
        setMembers([]);
        setLoading(false);
        return;
      }

      setAuthorized(true);
      setIsGroupAdmin(myMembership.member_role === "admin");

      const [threadRes, msgsRes, memRes] = await Promise.all([
        supabase.from("chat_threads").select("id, yatra_id").eq("id", threadId).maybeSingle(),
        supabase
          .from("chat_messages")
          .select("id, body, sender_id, is_pinned, is_announcement, created_at, attachment_path")
          .eq("thread_id", threadId)
          .order("created_at", { ascending: true }),
        supabase.from("chat_members").select("user_id, member_role").eq("thread_id", threadId),
      ]);

      if (threadRes.error) throw threadRes.error;
      if (msgsRes.error) throw msgsRes.error;

      let meta: ThreadYatraMeta | null = null;
      let orgProfileInfo: {
        profile_id?: string | null;
        organiser_name: string;
        logo_path: string | null;
      } | null = null;

      if (threadRes.data?.yatra_id) {
        const { data: card } = await supabase
          .from("yatra_cards")
          .select(
            "id, name, cover_path, departure_date, return_date, status, starting_city_name, destination_name, organiser_id, organiser_name, organiser_logo, verification_status",
          )
          .eq("id", threadRes.data.yatra_id)
          .maybeSingle();

        if (card) {
          meta = {
            yatraId: card.id as string,
            yatraName: card.name as string,
            coverPath: (card.cover_path as string | null) ?? null,
            routeLabel: [card.starting_city_name, card.destination_name].filter(Boolean).join(" → "),
            departureDate: card.departure_date as string,
            returnDate: card.return_date as string,
            status: card.status as string,
            organiserId: (card.organiser_id as string | null) ?? null,
            organiserName: (card.organiser_name as string) ?? "Yatra Organiser",
            organiserVerified: card.verification_status === "verified",
          };

          if (meta.organiserId) {
            const { data: orgRow } = await supabase
              .from("organisers")
              .select("profile_id, organiser_name, logo_path")
              .eq("id", meta.organiserId)
              .maybeSingle();
            if (orgRow) {
              orgProfileInfo = orgRow as {
                profile_id: string | null;
                organiser_name: string;
                logo_path: string | null;
              };
            }
          }
        }
      }

      setYatraMeta(meta);

      const msgRows = (msgsRes.data ?? []) as ChatMessageItem[];
      setMessages(msgRows);
      void resolveSignedAttachments(msgRows);

      const rawMembers = (memRes.data ?? []) as { user_id: string; member_role: string }[];
      const resolvedMap = await fetchPublicParticipantsMap(rawMembers, orgProfileInfo);
      setParticipantMap(resolvedMap);
      setMembers(
        Array.from(resolvedMap.values()).sort((a, b) =>
          a.memberRole === b.memberRole
            ? a.displayName.localeCompare(b.displayName)
            : a.memberRole === "admin"
              ? -1
              : 1,
        ),
      );

      const latestIso = msgRows.length
        ? msgRows[msgRows.length - 1].created_at
        : new Date().toISOString();
      await markThreadRead(profile.userId, threadId, latestIso);
    } catch (err) {
      setError(extractChatError(err, "Could not load chat."));
    } finally {
      setLoading(false);
    }
  }, [threadId, profile?.userId, resolveSignedAttachments]);

  useEffect(() => {
    setLoading(true);
    void load();
    if (!threadId || !profile?.userId) return;

    const channel = supabase
      .channel(`chat-${threadId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages", filter: `thread_id=eq.${threadId}` },
        () => {
          void load();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_members",
          filter: `thread_id=eq.${threadId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, threadId, profile?.userId]);

  async function send() {
    if (!profile?.userId || !threadId || !authorized || !text.trim() || sending) return;
    const body = text.trim();
    const isAnnouncement = sendAnnouncementMode && isGroupAdmin;
    setSending(true);
    setError(null);

    try {
      const { data: inserted, error: insertError } = await supabase
        .from("chat_messages")
        .insert({
          thread_id: threadId,
          sender_id: profile.userId,
          body,
          is_announcement: isAnnouncement,
        })
        .select("id, body, sender_id, is_pinned, is_announcement, created_at, attachment_path")
        .single();
      if (insertError) throw insertError;

      if (inserted) {
        const nextMsg = inserted as ChatMessageItem;
        setMessages((prev) =>
          prev.some((m) => m.id === nextMsg.id) ? prev : [...prev, nextMsg],
        );
        void markThreadRead(profile.userId, threadId, nextMsg.created_at);
      } else {
        await load();
      }
      setText("");
      setSendAnnouncementMode(false);
    } catch (err) {
      setError(extractChatError(err, "Could not send message."));
    } finally {
      setSending(false);
    }
  }

  async function attach() {
    if (!profile?.userId || !threadId || !authorized || attaching) return;
    setError(null);

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: false,
      selectionLimit: 1,
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return;

    const asset = picked.assets[0];
    const prepared = await prepareImageForUpload(asset, "chat");
    setPendingPhoto({
      uri: prepared.uri,
      base64: prepared.base64,
      ext: prepared.ext,
      caption: "",
    });
  }

  function cancelPendingPhoto() {
    if (attaching) return;
    setPendingPhoto(null);
  }

  async function confirmSendPhoto() {
    if (!profile?.userId || !threadId || !authorized || !pendingPhoto || attaching) return;
    const { uri, base64, ext, caption } = pendingPhoto;
    const isAnnouncement = sendAnnouncementMode && isGroupAdmin;
    setAttaching(true);
    setError(null);

    try {
      const storagePath = `${threadId}/${Date.now()}.${ext}`;
      await uploadImage("chat-files", storagePath, uri, { base64, skipCompression: true });
      const { data: inserted, error: msgErr } = await supabase
        .from("chat_messages")
        .insert({
          thread_id: threadId,
          sender_id: profile.userId,
          body: caption.trim(),
          attachment_path: storagePath,
          is_announcement: isAnnouncement,
        })
        .select("id, body, sender_id, is_pinned, is_announcement, created_at, attachment_path")
        .single();
      if (msgErr) throw msgErr;

      setPendingPhoto(null);
      setSendAnnouncementMode(false);
      if (inserted) {
        const nextMsg = inserted as ChatMessageItem;
        void resolveSignedAttachments([nextMsg]);
        setMessages((prev) =>
          prev.some((m) => m.id === nextMsg.id) ? prev : [...prev, nextMsg],
        );
        void markThreadRead(profile.userId, threadId, nextMsg.created_at);
      } else {
        await load();
      }
    } catch (err) {
      setError(extractChatError(err, "Could not share image."));
    } finally {
      setAttaching(false);
    }
  }

  async function togglePin(msg: ChatMessageItem) {
    if (!isGroupAdmin) return;
    const sender = participantMap.get(msg.sender_id);
    if (sender?.memberRole !== "admin" && msg.sender_id !== profile?.userId) return;
    const { error: pinErr } = await supabase
      .from("chat_messages")
      .update({ is_pinned: !msg.is_pinned })
      .eq("id", msg.id);
    if (pinErr) {
      setError(extractChatError(pinErr, "Could not update pin state."));
      return;
    }
    await load();
  }

  const pinnedMessages = useMemo(() => messages.filter((m) => m.is_pinned), [messages]);
  const coverUri = mediaUrl(yatraMeta?.coverPath);

  if (loading) {
    return (
      <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
        <View style={s.header}>
          <Pressable onPress={goBackToChats} style={s.headerIconBtn} hitSlop={8}>
            <ArrowLeft size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
          </Pressable>
          <View style={s.headerTitleCol}>
            <Text style={s.headerTitle}>Yatra Group</Text>
            <Text style={s.headerSub}>Loading conversation…</Text>
          </View>
        </View>
        <View style={s.centerState}>
          <View style={s.loadingIconBox}>
            <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} size="small" />
          </View>
          <Text style={s.stateTitle}>loading previous chats...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!authorized) {
    return (
      <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
        <View style={s.header}>
          <Pressable onPress={goBackToChats} style={s.headerIconBtn} hitSlop={8}>
            <ArrowLeft size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
          </Pressable>
          <View style={s.headerTitleCol}>
            <Text style={s.headerTitle}>Yatra Group</Text>
            <Text style={s.headerSub}>Access restricted</Text>
          </View>
        </View>
        <View style={s.centerState}>
          <View style={s.deniedCard}>
            <View style={s.loadingIconBox}>
              <ShieldAlert size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            </View>
            <Text style={s.deniedTitle}>Group access required</Text>
            <Text style={s.deniedSub}>
              Only confirmed participants manually added by the Yatra organiser can view or send
              messages in this group. If you recently completed payment, please wait for the
              organiser to add you.
            </Text>
            <Pressable style={s.primaryBtn} onPress={goBackToChats}>
              <Text style={s.primaryBtnText}>Back to Chats</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      {/* Chat Header */}
      <View style={s.header}>
        <Pressable
          onPress={goBackToChats}
          style={({ pressed }) => [s.headerIconBtn, pressed && { opacity: 0.75 }]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to chats"
        >
          <ArrowLeft size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
        </Pressable>

        <Pressable
          style={s.headerCenter}
          onPress={() => setInfoOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open group information"
        >
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={s.headerThumb} contentFit="cover" />
          ) : (
            <View style={s.headerThumbFallback}>
              <Text style={s.headerThumbInitials}>
                {initialsForName(yatraMeta?.yatraName ?? "Yatra Group")}
              </Text>
            </View>
          )}
          <View style={s.headerTitleCol}>
            <Text style={s.headerTitle} numberOfLines={1}>
              {yatraMeta?.yatraName ?? "Yatra Group"}
            </Text>
            <Text style={s.headerSub} numberOfLines={1}>
              {members.length} {members.length === 1 ? "member" : "members"}
            </Text>
          </View>
        </Pressable>

        <Pressable
          style={({ pressed }) => [s.infoIconBtn, pressed && { opacity: 0.78 }]}
          onPress={() => setInfoOpen(true)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Group information"
        >
          <Info size={18} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
        </Pressable>
      </View>

      {/* Pinned Banner */}
      {pinnedMessages.length > 0 ? (
        <Pressable
          style={({ pressed }) => [s.pinnedBanner, pressed && { opacity: 0.85 }]}
          onPress={() => {
            const latestPinned = pinnedMessages[pinnedMessages.length - 1];
            const idx = messages.findIndex((m) => m.id === latestPinned.id);
            if (idx >= 0) {
              listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.3 });
            }
          }}
        >
          <Pin size={13} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
          <View style={{ flex: 1 }}>
            <Text style={s.pinnedLabel}>Pinned announcement</Text>
            <Text style={s.pinnedBody} numberOfLines={1}>
              {pinnedMessages[pinnedMessages.length - 1].body || "Pinned attachment"}
            </Text>
          </View>
        </Pressable>
      ) : null}

      {/* Error Strip */}
      {error ? (
        <View style={s.errorBar}>
          <AlertCircle size={14} strokeWidth={2} color="#B42318" />
          <Text style={s.errorBarText}>{error}</Text>
        </View>
      ) : null}

      {/* Messages + Sticky Composer */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          style={s.list}
          contentContainerStyle={s.listContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (messages.length > 0) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          ListEmptyComponent={
            <View style={s.emptyChatBox}>
              <View style={s.emptyChatIcon}>
                <MessagesSquare size={22} strokeWidth={1.9} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.emptyChatTitle}>
                Welcome to {yatraMeta?.yatraName ?? "the Yatra Group"}
              </Text>
              <Text style={s.emptyChatSub}>
                Say namaste to your co-travellers or wait for trip updates from the organiser.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const isMine = item.sender_id === profile?.userId;
            const sender = participantMap.get(item.sender_id);
            const senderName = isMine ? "You" : sender?.displayName ?? "Group Member";
            const senderIsAdmin = sender?.memberRole === "admin";
            const signedUri = item.attachment_path ? signedImages[item.attachment_path] : null;
            const canPin = Boolean(isGroupAdmin && senderIsAdmin);

            const prev = index > 0 ? messages[index - 1] : null;
            const itemDayKey = new Date(item.created_at).toDateString();
            const prevDayKey = prev ? new Date(prev.created_at).toDateString() : null;
            const showDateDivider = !prev || itemDayKey !== prevDayKey;

            const isWithinFiveMins =
              prev &&
              Math.abs(
                new Date(item.created_at).getTime() - new Date(prev.created_at).getTime(),
              ) <
              5 * 60 * 1000;
            const isGroupedWithPrev = Boolean(
              !showDateDivider && prev && prev.sender_id === item.sender_id && isWithinFiveMins,
            );
            const showSenderHeader = !isGroupedWithPrev;

            return (
              <View>
                {showDateDivider ? (
                  <View style={s.dateDividerWrap}>
                    <View style={s.dateDividerPill}>
                      <Text style={s.dateDividerText}>
                        {formatChatDateDivider(item.created_at)}
                      </Text>
                    </View>
                  </View>
                ) : null}
                <ChatMessageBubble
                  item={item}
                  isMine={isMine}
                  senderName={senderName}
                  senderPhotoPath={sender?.photoPath ?? null}
                  senderIsAdmin={senderIsAdmin}
                  showSenderHeader={showSenderHeader}
                  isGroupedWithPrev={isGroupedWithPrev}
                  signedUri={signedUri ?? null}
                  canPin={canPin}
                  onPressImage={(uri) => setPreviewImageUrl(uri)}
                  onTogglePin={(msg) => void togglePin(msg)}
                />
              </View>
            );
          }}
        />

        {/* Composer */}
        <View style={s.composerContainer}>
          {isGroupAdmin ? (
            <Pressable
              style={[s.announceToggle, sendAnnouncementMode && s.announceToggleActive]}
              onPress={() => setSendAnnouncementMode((prev) => !prev)}
            >
              <Megaphone
                size={13}
                strokeWidth={2}
                color={
                  sendAnnouncementMode
                    ? homeTheme.colors.WHITE
                    : homeTheme.colors.PRIMARY_PURPLE
                }
              />
              <Text
                style={[
                  s.announceToggleText,
                  sendAnnouncementMode && s.announceToggleTextActive,
                ]}
              >
                {sendAnnouncementMode
                  ? "Sending as Organiser Announcement"
                  : "Send as Organiser Announcement"}
              </Text>
            </Pressable>
          ) : null}

          <View style={s.composerRow}>
            <Pressable
              style={({ pressed }) => [
                s.attachBtn,
                attaching && s.btnDisabled,
                pressed && !attaching && { opacity: 0.8 },
              ]}
              onPress={() => void attach()}
              disabled={attaching}
              accessibilityLabel="Add photo"
            >
              {attaching ? (
                <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
              ) : (
                <Plus size={20} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
              )}
            </Pressable>

            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Write a message..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              multiline
              style={s.composerInput}
            />

            <Pressable
              style={({ pressed }) => [
                s.sendBtn,
                (!text.trim() || sending) && s.sendBtnDisabled,
                pressed && text.trim() && !sending && { opacity: 0.88 },
              ]}
              onPress={() => void send()}
              disabled={!text.trim() || sending}
              accessibilityLabel="Send message"
            >
              {sending ? (
                <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
              ) : (
                <Send size={16} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Group Info Bottom Sheet Modal */}
      <Modal
        visible={infoOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setInfoOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setInfoOpen(false)}>
          <Pressable
            style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
            onPress={() => undefined}
          >
            <View style={s.modalHandle} />

            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Group Information</Text>
              <Pressable onPress={() => setInfoOpen(false)} hitSlop={8} style={s.modalCloseBtn}>
                <X size={18} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.modalBody}>
              {yatraMeta ? (
                <View style={s.yatraSummaryCard}>
                  <Text style={s.yatraSummaryTitle}>{yatraMeta.yatraName}</Text>

                  <View style={s.yatraMetaRow}>
                    <MapPin size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.yatraSummaryMeta}>{yatraMeta.routeLabel}</Text>
                  </View>

                  <View style={s.yatraMetaRow}>
                    <Calendar size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.yatraSummaryMeta}>
                      {formatYatraDateRange(yatraMeta.departureDate, yatraMeta.returnDate)}
                    </Text>
                  </View>

                  <View style={s.yatraMetaRow}>
                    <BadgeCheck
                      size={13}
                      strokeWidth={2}
                      color={
                        yatraMeta.organiserVerified
                          ? homeTheme.colors.PRIMARY_PURPLE
                          : homeTheme.colors.SECONDARY_TEXT
                      }
                    />
                    <Text style={s.yatraSummaryOrg}>
                      Organiser: {yatraMeta.organiserName}
                      {yatraMeta.organiserVerified ? " · Verified" : ""}
                    </Text>
                  </View>

                  <View style={s.modalLinksRow}>
                    {profile?.role === "traveller" ? (
                      <>
                        <Pressable
                          style={({ pressed }) => [s.modalLinkBtn, pressed && { opacity: 0.8 }]}
                          onPress={() => {
                            setInfoOpen(false);
                            router.push(`/user/yatra/${yatraMeta.yatraId}`);
                          }}
                        >
                          <Text style={s.modalLinkBtnText}>View Yatra</Text>
                        </Pressable>
                        {yatraMeta.organiserId ? (
                          <Pressable
                            style={({ pressed }) => [s.modalLinkBtn, pressed && { opacity: 0.8 }]}
                            onPress={() => {
                              setInfoOpen(false);
                              router.push(`/user/organiser/${yatraMeta.organiserId}`);
                            }}
                          >
                            <Text style={s.modalLinkBtnText}>Organiser Profile</Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : null}

                    {isGroupAdmin && profile?.role === "organiser" ? (
                      <Pressable
                        style={({ pressed }) => [s.modalLinkBtn, pressed && { opacity: 0.8 }]}
                        onPress={() => {
                          setInfoOpen(false);
                          router.push(`/organiser/participants/${yatraMeta.yatraId}`);
                        }}
                      >
                        <Text style={s.modalLinkBtnText}>Manage Group Members</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}

              <View style={s.membersHeaderRow}>
                <Users size={15} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
                <Text style={s.membersHeading}>Participants ({members.length})</Text>
              </View>

              {members.map((member) => {
                const avatar = mediaUrl(member.photoPath);
                return (
                  <View key={member.userId} style={s.memberRow}>
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={s.memberAvatar} contentFit="cover" />
                    ) : (
                      <View style={s.memberAvatarFallback}>
                        <Text style={s.memberAvatarInitials}>
                          {initialsForName(member.displayName)}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={s.memberName}>
                        {member.displayName}
                        {member.userId === profile?.userId ? " (You)" : ""}
                      </Text>
                      {member.subtitle ? (
                        <Text style={s.memberSub}>{member.subtitle}</Text>
                      ) : null}
                    </View>
                    {member.memberRole === "admin" ? (
                      <View style={s.orgBadge}>
                        <Text style={s.orgBadgeText}>Organiser</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Confirm Single Photo Send Modal */}
      <Modal
        visible={Boolean(pendingPhoto)}
        transparent
        animationType="fade"
        onRequestClose={cancelPendingPhoto}
      >
        <KeyboardAvoidingView
          style={s.photoConfirmBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={s.photoConfirmCard}>
            <View style={s.photoConfirmHeader}>
              <Text style={s.photoConfirmTitle}>Send Photo</Text>
              <Pressable
                onPress={cancelPendingPhoto}
                disabled={attaching}
                hitSlop={8}
                style={s.modalCloseBtn}
              >
                <X size={17} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            </View>

            {pendingPhoto ? (
              <Image
                source={{ uri: pendingPhoto.uri }}
                style={s.photoConfirmPreview}
                contentFit="contain"
              />
            ) : null}

            <TextInput
              value={pendingPhoto?.caption ?? ""}
              onChangeText={(caption) =>
                setPendingPhoto((prev) => (prev ? { ...prev, caption } : null))
              }
              placeholder="Add a caption (optional)..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              editable={!attaching}
              multiline
              style={s.photoCaptionInput}
            />

            {error ? <Text style={s.photoErrorText}>{error}</Text> : null}

            <View style={s.photoConfirmActions}>
              <Pressable
                style={[s.photoCancelBtn, attaching && s.btnDisabled]}
                onPress={cancelPendingPhoto}
                disabled={attaching}
              >
                <Text style={s.photoCancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[s.photoSendBtn, attaching && s.btnDisabled]}
                onPress={() => void confirmSendPhoto()}
                disabled={attaching}
              >
                {attaching ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <>
                    <Send size={14} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
                    <Text style={s.photoSendBtnText}>Send Photo</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Fullscreen Image Lightbox */}
      <Modal
        visible={Boolean(previewImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <View style={s.lightboxBackdrop}>
          <Pressable
            onPress={() => setPreviewImageUrl(null)}
            style={[s.lightboxCloseBtn, { top: Math.max(insets.top, 16) + 8 }]}
            hitSlop={10}
          >
            <X size={20} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
          </Pressable>
          {previewImageUrl ? (
            <Image source={{ uri: previewImageUrl }} style={s.lightboxImg} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: homeTheme.colors.WHITE,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  infoIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  headerThumb: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
  },
  headerThumbFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  headerThumbInitials: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  headerSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  pinnedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderLeftWidth: 3,
    borderLeftColor: homeTheme.colors.PRIMARY_PURPLE,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(104, 69, 184, 0.22)",
  },
  pinnedLabel: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  pinnedBody: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  errorBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#FEF3F2",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#FECDCA",
  },
  errorBarText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },

  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 16,
  },
  dateDividerWrap: {
    alignItems: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  dateDividerPill: {
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dateDividerText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  emptyChatBox: {
    marginTop: 32,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 8,
  },
  emptyChatIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyChatTitle: {
    fontSize: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    textAlign: "center",
  },
  emptyChatSub: {
    fontSize: 12,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },

  composerContainer: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  announceToggle: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  announceToggleActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  announceToggleText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  announceToggleTextActive: {
    color: homeTheme.colors.WHITE,
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  composerInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 108,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  btnDisabled: {
    opacity: 0.55,
  },

  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  loadingIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  deniedCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 10,
    width: "100%",
  },
  deniedTitle: {
    fontSize: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
  deniedSub: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  primaryBtn: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 4,
  },
  primaryBtnText: {
    color: homeTheme.colors.WHITE,
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.38)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "82%",
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 15.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    paddingBottom: 16,
    gap: 12,
  },
  yatraSummaryCard: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 6,
  },
  yatraSummaryTitle: {
    fontSize: 14.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
    marginBottom: 2,
  },
  yatraMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  yatraSummaryMeta: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraSummaryOrg: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalLinksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  modalLinkBtn: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  modalLinkBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  membersHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 4,
  },
  membersHeading: {
    fontSize: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  privacyHint: {
    fontSize: 11.5,
    lineHeight: 16.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  memberAvatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  memberAvatarInitials: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  memberName: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  memberSub: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  orgBadge: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  orgBadgeText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  photoConfirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 12, 28, 0.55)",
    justifyContent: "center",
    padding: 18,
  },
  photoConfirmCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  photoConfirmHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  photoConfirmTitle: {
    fontSize: 15.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  photoConfirmPreview: {
    width: "100%",
    height: 240,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  photoCaptionInput: {
    minHeight: 42,
    maxHeight: 96,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  photoErrorText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  photoConfirmActions: {
    flexDirection: "row",
    gap: 10,
  },
  photoCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  photoCancelBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  photoSendBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  photoSendBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 12, 28, 0.94)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  lightboxCloseBtn: {
    position: "absolute",
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  lightboxImg: {
    width: "100%",
    height: "75%",
  },
});
