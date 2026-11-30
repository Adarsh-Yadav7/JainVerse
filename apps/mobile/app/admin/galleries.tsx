import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ReasonModal } from "@/src/components/ReasonModal";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type GalleryStatus = "draft" | "published" | "hidden";

type PhotoItem = {
  id: string;
  storage_path: string;
  caption: string | null;
  is_hidden: boolean;
  hidden_reason: string | null;
};

type GalleryItem = {
  id: string;
  yatra_id: string;
  organiser_id: string;
  caption: string | null;
  status: GalleryStatus;
  moderation_reason: string | null;
  published_at: string | null;
  yatra_name: string;
  organiser_name: string;
  photos: PhotoItem[];
};

const FILTERS: ("all" | GalleryStatus)[] = ["all", "published", "draft", "hidden"];

export default function AdminGalleriesScreen() {
  const [rows, setRows] = useState<GalleryItem[]>([]);
  const [filter, setFilter] = useState<"all" | GalleryStatus>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inspectPhoto, setInspectPhoto] = useState<{ gallery: GalleryItem; photo: PhotoItem } | null>(null);
  const [hideModal, setHideModal] = useState<
    | { kind: "gallery"; item: GalleryItem }
    | { kind: "photo"; gallery: GalleryItem; photo: PhotoItem }
    | null
  >(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data: galleries, error: gErr } = await supabase
        .from("organiser_yatra_galleries")
        .select("id, yatra_id, organiser_id, caption, status, moderation_reason, published_at")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (gErr) throw gErr;

      const list = (galleries ?? []) as {
        id: string;
        yatra_id: string;
        organiser_id: string;
        caption: string | null;
        status: GalleryStatus;
        moderation_reason: string | null;
        published_at: string | null;
      }[];
      if (list.length === 0) {
        setRows([]);
        return;
      }

      const galIds = list.map((g) => g.id);
      const yatraIds = Array.from(new Set(list.map((g) => g.yatra_id)));
      const orgIds = Array.from(new Set(list.map((g) => g.organiser_id)));

      const [yatrasRes, orgsRes, photosRes] = await Promise.all([
        supabase.from("yatras").select("id, name").in("id", yatraIds),
        supabase.from("organisers").select("id, organiser_name").in("id", orgIds),
        supabase
          .from("organiser_yatra_photos")
          .select("id, gallery_id, storage_path, caption, is_hidden, hidden_reason, sort_order")
          .in("gallery_id", galIds)
          .order("sort_order", { ascending: true }),
      ]);

      const yatraById = new Map((yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]));
      const orgById = new Map((orgsRes.data ?? []).map((o) => [o.id as string, o.organiser_name as string]));
      const photosByGal = new Map<string, PhotoItem[]>();

      for (const p of photosRes.data ?? []) {
        const gid = p.gallery_id as string;
        const arr = photosByGal.get(gid) ?? [];
        arr.push({
          id: p.id as string,
          storage_path: p.storage_path as string,
          caption: (p.caption as string | null) ?? null,
          is_hidden: Boolean(p.is_hidden),
          hidden_reason: (p.hidden_reason as string | null) ?? null,
        });
        photosByGal.set(gid, arr);
      }

      setRows(
        list.map((g) => ({
          ...g,
          yatra_name: yatraById.get(g.yatra_id) ?? "Yatra",
          organiser_name: orgById.get(g.organiser_id) ?? "Organiser",
          photos: photosByGal.get(g.id) ?? [],
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load galleries.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  async function submitHide(reason: string) {
    if (!hideModal) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (hideModal.kind === "gallery") {
        await rpc("admin_moderate_gallery", {
          p_gallery_id: hideModal.item.id,
          p_hide: true,
          p_reason: reason,
        });
        setMessage(`Gallery for "${hideModal.item.yatra_name}" hidden.`);
      } else {
        await rpc("admin_moderate_photo", {
          p_photo_id: hideModal.photo.id,
          p_hide: true,
          p_reason: reason,
        });
        setInspectPhoto(null);
        setMessage(`Photo hidden from "${hideModal.gallery.yatra_name}".`);
      }
      setHideModal(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed.");
    } finally {
      setBusy(false);
    }
  }

  function confirmRestoreGallery(item: GalleryItem) {
    Alert.alert("Restore gallery?", `Publish "${item.yatra_name}" gallery again?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Restore",
        onPress: () =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              await rpc("admin_moderate_gallery", {
                p_gallery_id: item.id,
                p_hide: false,
                p_reason: "Restored by admin",
              });
              setMessage(`Restored "${item.yatra_name}" gallery.`);
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not restore gallery.");
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  }

  function confirmRestorePhoto(gallery: GalleryItem, photo: PhotoItem) {
    Alert.alert("Restore photo?", `Make this photo visible in "${gallery.yatra_name}" again?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Restore",
        onPress: () =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              await rpc("admin_moderate_photo", {
                p_photo_id: photo.id,
                p_hide: false,
                p_reason: "Restored by admin",
              });
              setInspectPhoto(null);
              setMessage("Photo restored.");
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not restore photo.");
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.countText}>{visible.length} galleries</Text>
        </View>

        <Title>Photo galleries</Title>
        <Muted>
          Organisers publish galleries directly. Tap any photo to inspect full-size and hide/restore individual photos or entire galleries.
        </Muted>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FILTERS.map((key) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{key}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading galleries…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No galleries match</Text>
            <Muted>Organiser post-Yatra photo galleries appear here once uploaded.</Muted>
          </Card>
        ) : (
          visible.map((item) => {
            const hiddenPhotos = item.photos.filter((p) => p.is_hidden).length;
            return (
              <Card key={item.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.yatraTitle}>{item.yatra_name}</Text>
                  <Pill label={item.status} />
                </View>
                <Muted>
                  By {item.organiser_name} · {item.photos.length}/10 photos
                  {hiddenPhotos > 0 ? ` (${hiddenPhotos} hidden)` : ""}
                </Muted>
                {item.caption ? <Muted>{item.caption}</Muted> : null}
                {item.moderation_reason ? <Muted>Moderation reason: {item.moderation_reason}</Muted> : null}

                {item.photos.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
                    {item.photos.map((photo) => {
                      const uri = mediaUrl(photo.storage_path);
                      return uri ? (
                        <Pressable
                          key={photo.id}
                          onPress={() => setInspectPhoto({ gallery: item, photo })}
                          style={styles.thumbWrap}
                        >
                          <Image
                            source={{ uri }}
                            style={[styles.thumb, photo.is_hidden && styles.thumbHidden]}
                            contentFit="cover"
                          />
                          {photo.is_hidden ? (
                            <View style={styles.hiddenBadge}>
                              <Text style={styles.hiddenBadgeText}>HIDDEN</Text>
                            </View>
                          ) : null}
                        </Pressable>
                      ) : null;
                    })}
                  </ScrollView>
                ) : null}

                <View style={styles.actionRow}>
                  {item.status !== "hidden" ? (
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Hide gallery"
                        tone="danger"
                        busy={busy}
                        onPress={() => setHideModal({ kind: "gallery", item })}
                      />
                    </View>
                  ) : (
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Restore & publish gallery"
                        busy={busy}
                        onPress={() => confirmRestoreGallery(item)}
                      />
                    </View>
                  )}
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      {/* Full-size Photo Inspector Modal */}
      <Modal
        visible={Boolean(inspectPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setInspectPhoto(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.cardTop}>
              <Text style={styles.yatraTitle}>
                {inspectPhoto?.gallery.yatra_name ?? "Photo"}
              </Text>
              <Pressable onPress={() => setInspectPhoto(null)} hitSlop={8}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
            {inspectPhoto ? (
              <>
                <Muted>By {inspectPhoto.gallery.organiser_name}</Muted>
                {mediaUrl(inspectPhoto.photo.storage_path) ? (
                  <Image
                    source={{ uri: mediaUrl(inspectPhoto.photo.storage_path)! }}
                    style={styles.fullImg}
                    contentFit="contain"
                  />
                ) : null}
                {inspectPhoto.photo.caption ? <Muted>{inspectPhoto.photo.caption}</Muted> : null}
                {inspectPhoto.photo.is_hidden ? (
                  <>
                    <Muted>Hidden reason: {inspectPhoto.photo.hidden_reason || "—"}</Muted>
                    <Button
                      label="Restore photo"
                      busy={busy}
                      onPress={() => confirmRestorePhoto(inspectPhoto.gallery, inspectPhoto.photo)}
                    />
                  </>
                ) : (
                  <Button
                    label="Hide this photo"
                    tone="danger"
                    busy={busy}
                    onPress={() =>
                      setHideModal({
                        kind: "photo",
                        gallery: inspectPhoto.gallery,
                        photo: inspectPhoto.photo,
                      })
                    }
                  />
                )}
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <ReasonModal
        visible={Boolean(hideModal)}
        title={hideModal?.kind === "photo" ? "Hide this photo?" : "Hide entire gallery?"}
        subtitle="Hidden content is removed immediately from traveller feeds and organiser profiles."
        label="Moderation reason *"
        placeholder="State why this content violates policy..."
        confirmLabel="Hide content"
        busy={busy}
        onCancel={() => setHideModal(null)}
        onConfirm={(reason) => void submitHide(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countText: { fontSize: 13, fontWeight: "700", color: colors.muted },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink, textTransform: "capitalize" },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  yatraTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  thumbRow: { gap: 8, paddingVertical: 4 },
  thumbWrap: { position: "relative" },
  thumb: { width: 96, height: 96, borderRadius: 10, backgroundColor: colors.purpleSoft },
  thumbHidden: { opacity: 0.4 },
  hiddenBadge: {
    position: "absolute",
    bottom: 6,
    left: 6,
    backgroundColor: colors.danger,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  hiddenBadgeText: { color: colors.white, fontSize: 10, fontWeight: "700" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 12, 32, 0.72)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  closeText: { fontSize: 14, fontWeight: "700", color: colors.purple },
  fullImg: { width: "100%", height: 280, borderRadius: 12, backgroundColor: colors.bgSoft },
});
