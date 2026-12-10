import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StorageImage } from "@/src/components/StorageImage";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { CloseIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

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

export default function AdminGalleriesScreen() {
  const [rows, setRows] = useState<GalleryItem[]>([]);
  const [filter, setFilter] = useState<"all" | GalleryStatus>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inspectPhoto, setInspectPhoto] = useState<{
    gallery: GalleryItem;
    photo: PhotoItem;
  } | null>(null);
  const [dialogTarget, setDialogTarget] = useState<
    | { kind: "hide_gallery"; item: GalleryItem }
    | { kind: "restore_gallery"; item: GalleryItem }
    | { kind: "hide_photo"; gallery: GalleryItem; photo: PhotoItem }
    | { kind: "restore_photo"; gallery: GalleryItem; photo: PhotoItem }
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

      const yatraById = new Map(
        (yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]),
      );
      const orgById = new Map(
        (orgsRes.data ?? []).map((o) => [o.id as string, o.organiser_name as string]),
      );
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

  async function executeDialog(reason: string) {
    if (!dialogTarget) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (dialogTarget.kind === "hide_gallery") {
        await rpc("admin_moderate_gallery", {
          p_gallery_id: dialogTarget.item.id,
          p_hide: true,
          p_reason: reason,
        });
        setMessage(`Gallery for "${dialogTarget.item.yatra_name}" hidden.`);
      } else if (dialogTarget.kind === "restore_gallery") {
        await rpc("admin_moderate_gallery", {
          p_gallery_id: dialogTarget.item.id,
          p_hide: false,
          p_reason: reason || "Restored by admin",
        });
        setMessage(`Restored "${dialogTarget.item.yatra_name}" gallery.`);
      } else if (dialogTarget.kind === "hide_photo") {
        await rpc("admin_moderate_photo", {
          p_photo_id: dialogTarget.photo.id,
          p_hide: true,
          p_reason: reason,
        });
        setInspectPhoto(null);
        setMessage(`Photo hidden from "${dialogTarget.gallery.yatra_name}".`);
      } else {
        await rpc("admin_moderate_photo", {
          p_photo_id: dialogTarget.photo.id,
          p_hide: false,
          p_reason: reason || "Restored by admin",
        });
        setInspectPhoto(null);
        setMessage("Photo restored.");
      }
      setDialogTarget(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Photo galleries", showUtilityActions: true }}
      header={
        <AdminPageHeader
          title="Photo galleries"
          subtitle={`${visible.length} galleries · Tap any photo to inspect full-size`}
        />
      }
    >

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All", count: rows.length },
          { key: "published", label: "Published" },
          { key: "draft", label: "Draft" },
          { key: "hidden", label: "Hidden" },
        ]}
      />

      <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
      {error && rows.length > 0 ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={3} />
      ) : error && rows.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          title="No matching galleries"
          message="Organiser post-Yatra photo galleries appear here once uploaded."
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((item) => {
            const hiddenPhotos = item.photos.filter((p) => p.is_hidden).length;
            return (
              <AdminCard key={item.id}>
                <View style={s.rowBetween}>
                  <Text style={[adminType.cardHeading, { flex: 1 }]} numberOfLines={1}>
                    {item.yatra_name}
                  </Text>
                  <AdminStatusBadge label={item.status} />
                </View>
                <Text style={adminType.supporting}>
                  By {item.organiser_name} · {item.photos.length}/10 photos
                  {hiddenPhotos > 0 ? ` (${hiddenPhotos} hidden)` : ""}
                </Text>
                {item.caption ? <Text style={adminType.supporting}>{item.caption}</Text> : null}
                {item.moderation_reason ? (
                  <Text style={adminType.supporting}>
                    Moderation reason: {item.moderation_reason}
                  </Text>
                ) : null}

                {item.photos.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ flexGrow: 0 }}
                    contentContainerStyle={s.thumbRow}
                  >
                    {item.photos.map((photo) => (
                      <Pressable
                        key={photo.id}
                        onPress={() => setInspectPhoto({ gallery: item, photo })}
                        style={s.thumbWrap}
                      >
                        <StorageImage
                          path={photo.storage_path}
                          style={[s.thumb, photo.is_hidden && s.thumbHidden]}
                          contentFit="cover"
                        />
                        {photo.is_hidden ? (
                          <View style={s.hiddenBadge}>
                            <Text style={s.hiddenBadgeText}>HIDDEN</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}

                {item.status !== "hidden" ? (
                  <AdminButton
                    label="Hide gallery"
                    variant="destructive"
                    size="sm"
                    busy={busy}
                    onPress={() => setDialogTarget({ kind: "hide_gallery", item })}
                  />
                ) : (
                  <AdminButton
                    label="Restore & publish gallery"
                    variant="secondary"
                    size="sm"
                    busy={busy}
                    onPress={() => setDialogTarget({ kind: "restore_gallery", item })}
                  />
                )}
              </AdminCard>
            );
          })}
        </View>
      )}

      {/* Full-size Photo Inspector Modal */}
      <Modal
        visible={Boolean(inspectPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setInspectPhoto(null)}
      >
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setInspectPhoto(null)} />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.rowBetween}>
              <Text style={adminType.sectionHeading} numberOfLines={1}>
                {inspectPhoto?.gallery.yatra_name ?? "Photo"}
              </Text>
              <Pressable onPress={() => setInspectPhoto(null)} hitSlop={8}>
                <CloseIcon color={adminColors.mutedForeground} size={18} />
              </Pressable>
            </View>
            {inspectPhoto ? (
              <View style={{ gap: 10 }}>
                <Text style={adminType.supporting}>
                  By {inspectPhoto.gallery.organiser_name}
                </Text>
                <StorageImage
                  path={inspectPhoto.photo.storage_path}
                  style={s.fullImg}
                  contentFit="contain"
                />
                {inspectPhoto.photo.caption ? (
                  <Text style={adminType.supporting}>{inspectPhoto.photo.caption}</Text>
                ) : null}
                {inspectPhoto.photo.is_hidden ? (
                  <>
                    <Text style={adminType.supporting}>
                      Hidden reason: {inspectPhoto.photo.hidden_reason || "—"}
                    </Text>
                    <AdminButton
                      label="Restore photo"
                      variant="secondary"
                      busy={busy}
                      onPress={() =>
                        setDialogTarget({
                          kind: "restore_photo",
                          gallery: inspectPhoto.gallery,
                          photo: inspectPhoto.photo,
                        })
                      }
                    />
                  </>
                ) : (
                  <AdminButton
                    label="Hide this photo"
                    variant="destructive"
                    busy={busy}
                    onPress={() =>
                      setDialogTarget({
                        kind: "hide_photo",
                        gallery: inspectPhoto.gallery,
                        photo: inspectPhoto.photo,
                      })
                    }
                  />
                )}
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>

      <AdminConfirmationDialog
        visible={Boolean(dialogTarget)}
        title={
          dialogTarget?.kind === "hide_photo"
            ? "Hide this photo?"
            : dialogTarget?.kind === "hide_gallery"
              ? "Hide entire gallery?"
              : dialogTarget?.kind === "restore_gallery"
                ? "Restore gallery?"
                : "Restore photo?"
        }
        subtitle={
          dialogTarget?.kind === "hide_photo" || dialogTarget?.kind === "hide_gallery"
            ? "Hidden content is removed immediately from traveller feeds and organiser profiles."
            : "Make this content visible in published listings again."
        }
        confirmLabel={
          dialogTarget?.kind === "hide_photo" || dialogTarget?.kind === "hide_gallery"
            ? "Hide content"
            : "Restore"
        }
        tone={
          dialogTarget?.kind === "hide_photo" || dialogTarget?.kind === "hide_gallery"
            ? "destructive"
            : "primary"
        }
        withReason={
          dialogTarget?.kind === "hide_photo" || dialogTarget?.kind === "hide_gallery"
        }
        reasonRequired
        reasonLabel="Moderation reason *"
        reasonPlaceholder="State why this content violates policy..."
        busy={busy}
        onCancel={() => setDialogTarget(null)}
        onConfirm={(reason) => void executeDialog(reason)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  thumbRow: { gap: 8, paddingVertical: 4 },
  thumbWrap: {
    position: "relative",
    width: 84,
    height: 84,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: adminColors.muted,
    borderWidth: 1,
    borderColor: adminColors.border,
  },
  thumb: { width: "100%", height: "100%" },
  thumbHidden: { opacity: 0.35 },
  hiddenBadge: {
    position: "absolute",
    left: 4,
    right: 4,
    bottom: 4,
    backgroundColor: "rgba(37, 33, 45, 0.85)",
    borderRadius: 6,
    paddingVertical: 2,
    alignItems: "center",
  },
  hiddenBadgeText: {
    fontFamily: adminFonts.body,
    color: adminColors.primaryForeground,
    fontSize: 9.5,
    fontWeight: "700",
  },
  backdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: adminColors.surface,
    borderTopLeftRadius: adminRadii.sheet,
    borderTopRightRadius: adminRadii.sheet,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: adminColors.borderStrong,
  },
  fullImg: {
    width: "100%",
    height: 280,
    borderRadius: 12,
    backgroundColor: adminColors.muted,
  },
});
