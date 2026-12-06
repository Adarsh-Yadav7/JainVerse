import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  fetchPublicParticipantsMap,
  formatChatTime,
  initialsForName,
  markThreadRead,
  type GroupMemberDisplay,
} from "@/src/features/chat/chatHelpers";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { detectImageExtension, uploadImage } from "@/src/services/api";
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

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [yatraMeta, setYatraMeta] = useState<ThreadYatraMeta | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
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

  const listRef = useRef<FlatList<Message>>(null);
  const signedCacheRef = useRef<Record<string, string>>({});

  const resolveSignedAttachments = useCallback(async (rows: Message[]) => {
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
      // 1. Verify membership strictly (RLS also protects chat_threads / chat_messages)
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

      const msgRows = (msgsRes.data ?? []) as Message[];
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
        const nextMsg = inserted as Message;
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
      quality: 0.75,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return;

    const asset = picked.assets[0];
    setPendingPhoto({
      uri: asset.uri,
      base64: asset.base64,
      ext: detectImageExtension(asset),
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
      await uploadImage("chat-files", storagePath, uri, { base64 });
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
        const nextMsg = inserted as Message;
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

  async function togglePin(msg: Message) {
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
          <Pressable onPress={() => router.back()} style={s.backBtn} hitSlop={8}>
            <Text style={s.backText}>←</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>Yatra Group</Text>
            <Text style={s.headerSub}>Loading conversation…</Text>
          </View>
        </View>
        <View style={s.centerState}>
          <ActivityIndicator color={colors.purple} size="large" />
          <Text style={s.stateSub}>Checking group membership…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!authorized) {
    return (
      <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
        <View style={s.header}>
          <Pressable
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/user/chats");
            }}
            style={s.backBtn}
            hitSlop={8}
          >
            <Text style={s.backText}>←</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>Yatra Group</Text>
            <Text style={s.headerSub}>Access restricted</Text>
          </View>
        </View>
        <View style={s.centerState}>
          <View style={s.deniedCard}>
            <Text style={s.deniedTitle}>Group access required</Text>
            <Text style={s.deniedSub}>
              Only confirmed participants manually added by the Yatra organiser can view or send
              messages in this group. If you recently completed payment, please wait for the
              organiser to add you.
            </Text>
            <Pressable
              style={s.primaryBtn}
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace("/user/chats");
              }}
            >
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
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/user/chats");
          }}
          style={s.backBtn}
          hitSlop={8}
        >
          <Text style={s.backText}>←</Text>
        </Pressable>

        <Pressable style={s.headerCenter} onPress={() => setInfoOpen(true)}>
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={s.headerThumb} contentFit="cover" />
          ) : (
            <View style={s.headerThumbFallback}>
              <Text style={s.headerThumbInitials}>
                {initialsForName(yatraMeta?.yatraName ?? "Yatra Group")}
              </Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.headerTitle} numberOfLines={1}>
              {yatraMeta?.yatraName ?? "Yatra Group"}
            </Text>
            <Text style={s.headerSub} numberOfLines={1}>
              {members.length} {members.length === 1 ? "member" : "members"}
              {yatraMeta?.routeLabel ? ` · ${yatraMeta.routeLabel}` : ""}
            </Text>
          </View>
        </Pressable>

        <Pressable style={s.infoBtn} onPress={() => setInfoOpen(true)}>
          <Text style={s.infoBtnText}>Group Info</Text>
        </Pressable>
      </View>

      {/* Pinned Banner */}
      {pinnedMessages.length > 0 ? (
        <View style={s.pinnedBanner}>
          <Text style={s.pinnedLabel}>Pinned</Text>
          <Text style={s.pinnedBody} numberOfLines={2}>
            {pinnedMessages[pinnedMessages.length - 1].body || "Pinned attachment"}
          </Text>
        </View>
      ) : null}

      {/* Error Strip */}
      {error ? (
        <View style={s.errorBar}>
          <Text style={s.errorBarText}>{error}</Text>
        </View>
      ) : null}

      {/* Messages + Sticky Composer */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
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
              <Text style={s.emptyChatTitle}>Welcome to {yatraMeta?.yatraName ?? "the Yatra Group"}</Text>
              <Text style={s.emptyChatSub}>
                Say namaste to your fellow group members or wait for updates from the organiser.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = item.sender_id === profile?.userId;
            const sender = participantMap.get(item.sender_id);
            const senderName = isMine
              ? "You"
              : sender?.displayName ?? "Group Member";
            const senderIsAdmin = sender?.memberRole === "admin";
            const signedUri = item.attachment_path ? signedImages[item.attachment_path] : null;

            return (
              <View style={[s.msgWrap, isMine ? s.msgWrapMine : s.msgWrapOther]}>
                <View
                  style={[
                    s.bubble,
                    isMine ? s.bubbleMine : s.bubbleOther,
                    item.is_announcement && !isMine && s.bubbleAnnouncement,
                  ]}
                >
                  <View style={s.senderMetaRow}>
                    <Text
                      style={[
                        s.senderName,
                        isMine && s.senderNameMine,
                        senderIsAdmin && !isMine && s.senderNameOrg,
                      ]}
                    >
                      {senderName}
                      {senderIsAdmin && !isMine ? " · Organiser" : ""}
                    </Text>
                    {item.is_announcement ? (
                      <View style={s.announcementPill}>
                        <Text style={s.announcementPillText}>Announcement</Text>
                      </View>
                    ) : null}
                    {item.is_pinned ? (
                      <View style={s.pinnedPill}>
                        <Text style={s.pinnedPillText}>Pinned</Text>
                      </View>
                    ) : null}
                  </View>

                  {signedUri ? (
                    <Pressable onPress={() => setPreviewImageUrl(signedUri)}>
                      <Image source={{ uri: signedUri }} style={s.msgImage} contentFit="cover" />
                    </Pressable>
                  ) : item.attachment_path ? (
                    <View style={s.msgImagePlaceholder}>
                      <ActivityIndicator color={isMine ? colors.white : colors.purple} size="small" />
                      <Text style={[s.msgSubNote, isMine && { color: colors.white }]}>
                        Loading image…
                      </Text>
                    </View>
                  ) : null}

                  {item.body ? (
                    <Text style={[s.msgBody, isMine && s.msgBodyMine]}>{item.body}</Text>
                  ) : null}

                  <View style={s.msgFooter}>
                    <Text style={[s.msgTime, isMine && s.msgTimeMine]}>
                      {formatChatTime(item.created_at)}
                    </Text>

                    <View style={s.msgActions}>
                      {/* Organiser-only controls: only organiser messages can be pinned, never traveller messages */}
                      {isGroupAdmin && senderIsAdmin ? (
                        <Pressable onPress={() => void togglePin(item)} hitSlop={6}>
                          <Text style={[s.msgActionLink, isMine && s.msgActionLinkMine]}>
                            {item.is_pinned ? "Unpin" : "Pin"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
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
              <Text
                style={[
                  s.announceToggleText,
                  sendAnnouncementMode && s.announceToggleTextActive,
                ]}
              >
                {sendAnnouncementMode
                  ? "Sending as Organiser Announcement ✓"
                  : "Send as Organiser Announcement"}
              </Text>
            </Pressable>
          ) : null}

          <View style={s.composerRow}>
            <Pressable
              style={[s.attachBtn, attaching && s.btnDisabled]}
              onPress={() => void attach()}
              disabled={attaching}
              accessibilityLabel="Share image"
            >
              {attaching ? (
                <ActivityIndicator size="small" color={colors.purple} />
              ) : (
                <Text style={s.attachBtnText}>Photo</Text>
              )}
            </Pressable>

            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Write a message..."
              placeholderTextColor={colors.muted}
              multiline
              style={s.composerInput}
            />

            <Pressable
              style={[s.sendBtn, (!text.trim() || sending) && s.sendBtnDisabled]}
              onPress={() => void send()}
              disabled={!text.trim() || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={s.sendBtnText}>Send</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Group Info Modal */}
      <Modal visible={infoOpen} transparent animationType="slide" onRequestClose={() => setInfoOpen(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalSheet}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Group Information</Text>
              <Pressable onPress={() => setInfoOpen(false)} hitSlop={8}>
                <Text style={s.modalClose}>Close</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.modalBody}>
              {yatraMeta ? (
                <View style={s.yatraSummaryCard}>
                  <Text style={s.yatraSummaryTitle}>{yatraMeta.yatraName}</Text>
                  <Text style={s.yatraSummaryMeta}>
                    {yatraMeta.routeLabel} · {yatraMeta.departureDate} to {yatraMeta.returnDate}
                  </Text>
                  <Text style={s.yatraSummaryOrg}>
                    Organiser: {yatraMeta.organiserName}
                    {yatraMeta.organiserVerified ? " (Verified)" : ""}
                  </Text>

                  <View style={s.modalLinksRow}>
                    {profile?.role === "traveller" ? (
                      <>
                        <Pressable
                          style={s.modalLinkBtn}
                          onPress={() => {
                            setInfoOpen(false);
                            router.push(`/user/yatra/${yatraMeta.yatraId}`);
                          }}
                        >
                          <Text style={s.modalLinkBtnText}>View Yatra</Text>
                        </Pressable>
                        {yatraMeta.organiserId ? (
                          <Pressable
                            style={s.modalLinkBtn}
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
                        style={s.modalLinkBtn}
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

              <Text style={s.membersHeading}>
                Participants ({members.length})
              </Text>
              <Text style={s.privacyHint}>
                Only public profile details (name, photo, city, occupation) are visible. Private
                phone numbers, email, DOB and emergency contacts are never shared in groups.
              </Text>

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
          </View>
        </View>
      </Modal>

      {/* Confirm Photo Send Modal */}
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
              <Pressable onPress={cancelPendingPhoto} disabled={attaching} hitSlop={8}>
                <Text style={[s.modalClose, attaching && { opacity: 0.45 }]}>Cancel</Text>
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
              placeholderTextColor={colors.muted}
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
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={s.photoSendBtnText}>Send Photo</Text>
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
        <Pressable style={s.lightboxBackdrop} onPress={() => setPreviewImageUrl(null)}>
          {previewImageUrl ? (
            <Image source={{ uri: previewImageUrl }} style={s.lightboxImg} contentFit="contain" />
          ) : null}
          <Text style={s.lightboxClose}>Tap anywhere to close</Text>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.purpleDark,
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
    backgroundColor: colors.purpleSoft,
  },
  headerThumbFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerThumbInitials: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  headerSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  infoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  infoBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purple,
  },

  pinnedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: colors.purpleSoft,
    borderBottomWidth: 1,
    borderBottomColor: "#E2D2F7",
  },
  pinnedLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.purple,
    textTransform: "uppercase",
  },
  pinnedBody: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.purpleDark,
  },

  errorBar: {
    backgroundColor: "#FDECEC",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  errorBarText: {
    fontSize: 12.5,
    color: colors.danger,
    fontWeight: "600",
  },

  centerState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 12,
  },
  stateSub: {
    fontSize: 13.5,
    color: colors.muted,
  },
  deniedCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 10,
  },
  deniedTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  deniedSub: {
    fontSize: 13.5,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
  },
  primaryBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 6,
  },
  primaryBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 13.5,
  },

  list: { flex: 1 },
  listContent: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  emptyChatBox: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  emptyChatTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  emptyChatSub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },

  msgWrap: {
    flexDirection: "row",
  },
  msgWrapMine: {
    justifyContent: "flex-end",
  },
  msgWrapOther: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "84%",
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  bubbleMine: {
    backgroundColor: colors.purple,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomLeftRadius: 4,
  },
  bubbleAnnouncement: {
    backgroundColor: "#FAF5FF",
    borderColor: colors.purple,
  },
  senderMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  senderName: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.ink,
  },
  senderNameMine: {
    color: "#EDE2FB",
  },
  senderNameOrg: {
    color: colors.purple,
  },
  announcementPill: {
    backgroundColor: colors.gold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  announcementPillText: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.ink,
  },
  pinnedPill: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pinnedPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  msgImage: {
    width: 210,
    height: 160,
    borderRadius: 12,
    backgroundColor: "#EFEAF5",
  },
  msgImagePlaceholder: {
    width: 200,
    height: 90,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  msgSubNote: {
    fontSize: 11.5,
    color: colors.muted,
  },
  msgBody: {
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.ink,
  },
  msgBodyMine: {
    color: colors.white,
  },
  msgFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 2,
  },
  msgTime: {
    fontSize: 11,
    color: colors.muted,
  },
  msgTimeMine: {
    color: "#E4D3F9",
  },
  msgActions: {
    flexDirection: "row",
    gap: 10,
  },
  msgActionLink: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.purple,
  },
  msgActionLinkMine: {
    color: "#F3EAFB",
  },

  composerContainer: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  announceToggle: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  announceToggleActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  announceToggleText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.muted,
  },
  announceToggleTextActive: {
    color: colors.purpleDark,
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  attachBtn: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  attachBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
  },
  sendBtn: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendBtnText: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 13.5,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(33, 24, 43, 0.48)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: "82%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  modalClose: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.purple,
  },
  modalBody: {
    paddingTop: 14,
    paddingBottom: 24,
    gap: 12,
  },
  yatraSummaryCard: {
    backgroundColor: colors.bgSoft,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  yatraSummaryTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  yatraSummaryMeta: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: "600",
  },
  yatraSummaryOrg: {
    fontSize: 12.5,
    color: colors.muted,
  },
  modalLinksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  modalLinkBtn: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  modalLinkBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  membersHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 4,
  },
  privacyHint: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
  },
  memberAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  memberAvatarInitials: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  memberName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  memberSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  orgBadge: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  orgBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.purple,
  },

  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 12, 26, 0.94)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  lightboxImg: {
    width: "100%",
    height: "75%",
  },
  lightboxClose: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 14,
  },

  photoConfirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 14, 36, 0.56)",
    justifyContent: "center",
    padding: 18,
  },
  photoConfirmCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 12,
  },
  photoConfirmHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  photoConfirmTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  photoConfirmPreview: {
    width: "100%",
    height: 240,
    borderRadius: 14,
    backgroundColor: colors.bgSoft,
  },
  photoCaptionInput: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    maxHeight: 96,
    fontSize: 14,
    color: colors.ink,
  },
  photoErrorText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.danger,
  },
  photoConfirmActions: {
    flexDirection: "row",
    gap: 10,
  },
  photoCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  photoCancelBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  photoSendBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  photoSendBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.white,
  },
});
