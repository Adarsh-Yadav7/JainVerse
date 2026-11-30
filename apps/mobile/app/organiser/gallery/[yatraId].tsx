import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button, Card, ErrorText, Field, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { removeStorageFiles, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

const MAX_PHOTOS = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);

type YatraMeta = {
  id: string;
  name: string;
  status: string;
  completed_at: string | null;
  return_date: string;
  organiser_id: string;
};

type GalleryRow = {
  id: string;
  yatra_id: string;
  organiser_id: string;
  caption: string | null;
  status: "draft" | "published" | "hidden";
  published_at: string | null;
};

type PhotoRow = {
  id: string;
  gallery_id: string;
  yatra_id: string;
  storage_path: string;
  caption: string | null;
  sort_order: number;
};

function todayIstIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function extensionForAsset(asset: ImagePicker.ImagePickerAsset): string {
  const fromName = asset.fileName?.split(".").pop()?.toLowerCase() ?? "";
  if (ALLOWED_EXTS.has(fromName)) return fromName;
  const fromUri = asset.uri.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  if (ALLOWED_EXTS.has(fromUri)) return fromUri;
  if (asset.mimeType === "image/png") return "png";
  if (asset.mimeType === "image/webp") return "webp";
  return "jpg";
}

export default function OrganiserGalleryScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const { profile } = useSession();

  const [yatra, setYatra] = useState<YatraMeta | null>(null);
  const [gallery, setGallery] = useState<GalleryRow | null>(null);
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [galleryCaption, setGalleryCaption] = useState("");
  const [photoCaptions, setPhotoCaptions] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!yatraId) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: yatraData, error: yErr }, { data: galData, error: gErr }] = await Promise.all([
        supabase
          .from("yatras")
          .select("id, name, status, completed_at, return_date, organiser_id")
          .eq("id", yatraId)
          .maybeSingle(),
        supabase
          .from("organiser_yatra_galleries")
          .select("id, yatra_id, organiser_id, caption, status, published_at")
          .eq("yatra_id", yatraId)
          .maybeSingle(),
      ]);

      if (yErr) throw yErr;
      if (gErr) throw gErr;

      setYatra((yatraData as YatraMeta | null) ?? null);
      const gal = (galData as GalleryRow | null) ?? null;
      setGallery(gal);
      setGalleryCaption(gal?.caption ?? "");

      if (gal) {
        const { data: photoData, error: pErr } = await supabase
          .from("organiser_yatra_photos")
          .select("id, gallery_id, yatra_id, storage_path, caption, sort_order")
          .eq("gallery_id", gal.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        if (pErr) throw pErr;
        const rows = (photoData ?? []) as PhotoRow[];
        setPhotos(rows);
        setPhotoCaptions(Object.fromEntries(rows.map((p) => [p.id, p.caption ?? ""])));
      } else {
        setPhotos([]);
        setPhotoCaptions({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load gallery.");
    } finally {
      setLoading(false);
    }
  }, [yatraId]);

  useEffect(() => {
    void load();
  }, [load]);

  const organiserId = yatra?.organiser_id ?? profile?.organiserId ?? null;
  const isCompleted = Boolean(yatra && yatra.status === "completed" && yatra.completed_at);
  const returnDatePassed = Boolean(yatra && yatra.return_date <= todayIstIso());
  const isHidden = gallery?.status === "hidden";
  const canEdit = Boolean(yatra && isCompleted && returnDatePassed && !isHidden);
  const remainingSlots = Math.max(0, MAX_PHOTOS - photos.length);

  async function ensureGallery(): Promise<GalleryRow> {
    if (gallery) return gallery;
    if (!yatraId || !organiserId) throw new Error("Missing yatra or organiser.");
    const { data, error: insErr } = await supabase
      .from("organiser_yatra_galleries")
      .insert({
        yatra_id: yatraId,
        organiser_id: organiserId,
        caption: galleryCaption.trim() || null,
        status: "draft",
      })
      .select("id, yatra_id, organiser_id, caption, status, published_at")
      .single();
    if (insErr) throw insErr;
    const created = data as GalleryRow;
    setGallery(created);
    return created;
  }

  async function saveGalleryCaption() {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const target = await ensureGallery();
      const { data, error: updErr } = await supabase
        .from("organiser_yatra_galleries")
        .update({ caption: galleryCaption.trim() || null })
        .eq("id", target.id)
        .select("id, yatra_id, organiser_id, caption, status, published_at")
        .single();
      if (updErr) throw updErr;
      setGallery(data as GalleryRow);
      setStatusMessage("Gallery description saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save description.");
    } finally {
      setBusy(false);
    }
  }

  async function setGalleryStatus(nextStatus: "draft" | "published") {
    if (nextStatus === "published" && photos.length === 0) {
      setError("Upload at least 1 photo before publishing the gallery.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const target = await ensureGallery();
      const { data, error: updErr } = await supabase
        .from("organiser_yatra_galleries")
        .update({
          status: nextStatus,
          caption: galleryCaption.trim() || null,
        })
        .eq("id", target.id)
        .select("id, yatra_id, organiser_id, caption, status, published_at")
        .single();
      if (updErr) throw updErr;
      setGallery(data as GalleryRow);
      setStatusMessage(
        nextStatus === "published"
          ? "Gallery published. It now appears on your profile and the traveller Home feed."
          : "Gallery moved back to draft.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update gallery status.");
    } finally {
      setBusy(false);
    }
  }

  async function pickAndUploadPhotos() {
    if (!canEdit || !yatraId || remainingSlots <= 0) return;
    setError(null);
    setStatusMessage(null);

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.8,
    });
    if (picked.canceled || picked.assets.length === 0) return;

    const selected = picked.assets.slice(0, remainingSlots);
    const oversized = selected.find((a) => typeof a.fileSize === "number" && a.fileSize > MAX_FILE_BYTES);
    if (oversized) {
      setError("Each photo must be 10 MB or smaller.");
      return;
    }

    setBusy(true);
    try {
      const targetGallery = await ensureGallery();
      const startOrder = photos.length > 0 ? Math.max(...photos.map((p) => p.sort_order)) + 1 : 0;

      for (let i = 0; i < selected.length; i += 1) {
        const asset = selected[i];
        const ext = extensionForAsset(asset);
        const path = `gallery/${yatraId}/${Date.now()}-${i}.${ext}`;
        await uploadImage("yatra-media", path, asset.uri);
        const { error: insertErr } = await supabase.from("organiser_yatra_photos").insert({
          gallery_id: targetGallery.id,
          yatra_id: yatraId,
          storage_path: path,
          processing_status: "ready",
          sort_order: startOrder + i,
        });
        if (insertErr) {
          await removeStorageFiles("yatra-media", [path]).catch(() => undefined);
          throw insertErr;
        }
      }

      await load();
      setStatusMessage(`Uploaded ${selected.length} ${selected.length === 1 ? "photo" : "photos"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function replacePhoto(photo: PhotoRow) {
    if (!canEdit || !yatraId) return;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;

    const asset = picked.assets[0];
    if (typeof asset.fileSize === "number" && asset.fileSize > MAX_FILE_BYTES) {
      setError("Photo must be 10 MB or smaller.");
      return;
    }

    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const ext = extensionForAsset(asset);
      const nextPath = `gallery/${yatraId}/${Date.now()}.${ext}`;
      await uploadImage("yatra-media", nextPath, asset.uri);

      const { error: updErr } = await supabase
        .from("organiser_yatra_photos")
        .update({ storage_path: nextPath, processing_status: "ready" })
        .eq("id", photo.id);
      if (updErr) {
        await removeStorageFiles("yatra-media", [nextPath]).catch(() => undefined);
        throw updErr;
      }

      await removeStorageFiles("yatra-media", [photo.storage_path]).catch(() => undefined);
      await load();
      setStatusMessage("Photo replaced.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not replace photo.");
    } finally {
      setBusy(false);
    }
  }

  async function savePhotoCaption(photo: PhotoRow) {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const nextCaption = (photoCaptions[photo.id] ?? "").trim() || null;
      const { error: updErr } = await supabase
        .from("organiser_yatra_photos")
        .update({ caption: nextCaption })
        .eq("id", photo.id);
      if (updErr) throw updErr;
      setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, caption: nextCaption } : p)));
      setStatusMessage("Photo caption saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save photo caption.");
    } finally {
      setBusy(false);
    }
  }

  async function movePhoto(index: number, delta: -1 | 1) {
    const swapIndex = index + delta;
    if (swapIndex < 0 || swapIndex >= photos.length) return;
    const current = photos[index];
    const target = photos[swapIndex];
    setBusy(true);
    setError(null);
    try {
      const orderA = current.sort_order === target.sort_order ? index : current.sort_order;
      const orderB = current.sort_order === target.sort_order ? swapIndex : target.sort_order;
      await Promise.all([
        supabase.from("organiser_yatra_photos").update({ sort_order: orderB }).eq("id", current.id),
        supabase.from("organiser_yatra_photos").update({ sort_order: orderA }).eq("id", target.id),
      ]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder photos.");
    } finally {
      setBusy(false);
    }
  }

  function confirmDeletePhoto(photo: PhotoRow) {
    Alert.alert("Remove photo?", "This photo will be removed from the Yatra gallery.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => void deletePhoto(photo),
      },
    ]);
  }

  async function deletePhoto(photo: PhotoRow) {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const { error: delErr } = await supabase.from("organiser_yatra_photos").delete().eq("id", photo.id);
      if (delErr) throw delErr;
      await removeStorageFiles("yatra-media", [photo.storage_path]).catch(() => undefined);
      await load();
      setStatusMessage("Photo removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>
            {photos.length}/{MAX_PHOTOS} photos uploaded
          </Text>
        </View>
      </View>

      <Title>Post-Yatra photos</Title>
      {yatra ? <Muted>{yatra.name}</Muted> : null}

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading gallery…</Muted>
        </Card>
      ) : !yatra ? (
        <Card>
          <Muted>Yatra not found.</Muted>
        </Card>
      ) : (
        <>
          {!isCompleted ? (
            <Card>
              <Text style={styles.warnTitle}>Yatra must be completed first</Text>
              <Muted>
                Post-Yatra photos can only be uploaded after the Yatra is marked completed and its return date has passed.
              </Muted>
              <Button label="Go back to Yatra" tone="ghost" onPress={() => router.back()} />
            </Card>
          ) : !returnDatePassed ? (
            <Card>
              <Text style={styles.warnTitle}>Return date not reached yet</Text>
              <Muted>
                Return date is {yatra.return_date}. Photos unlock once the Yatra finishes on or before today.
              </Muted>
            </Card>
          ) : null}

          {isHidden ? (
            <Card>
              <Text style={styles.warnTitle}>Hidden by admin moderation</Text>
              <Muted>
                This gallery has been hidden by an administrator and cannot be modified or republished without admin approval.
              </Muted>
            </Card>
          ) : null}

          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>Gallery status</Text>
              <Pill label={gallery?.status ?? "draft"} />
            </View>
            <Field
              label="Gallery note (optional)"
              value={galleryCaption}
              onChangeText={setGalleryCaption}
              placeholder="Share a short note about this completed Yatra"
              multiline
              editable={canEdit && !busy}
            />
            {canEdit ? (
              <View style={styles.buttonRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Save note"
                    tone="ghost"
                    busy={busy}
                    onPress={() => void saveGalleryCaption()}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  {gallery?.status === "published" ? (
                    <Button
                      label="Move to draft"
                      tone="ghost"
                      busy={busy}
                      onPress={() => void setGalleryStatus("draft")}
                    />
                  ) : (
                    <Button
                      label="Publish gallery"
                      busy={busy}
                      onPress={() => void setGalleryStatus("published")}
                    />
                  )}
                </View>
              </View>
            ) : null}
          </Card>

          {canEdit ? (
            <Button
              label={
                remainingSlots > 0
                  ? `Upload photos (${remainingSlots} remaining)`
                  : "Maximum 10 photos reached"
              }
              busy={busy}
              onPress={() => {
                if (remainingSlots > 0) void pickAndUploadPhotos();
              }}
            />
          ) : null}

          {statusMessage ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{statusMessage}</Text>
            </View>
          ) : null}
          <ErrorText>{error}</ErrorText>

          {photos.length === 0 ? (
            <Card>
              <Text style={styles.sectionLabel}>No photos yet</Text>
              <Muted>
                Upload up to {MAX_PHOTOS} JPG, PNG, or WebP photos from this completed Yatra. Published photos appear on your organiser profile and the traveller Home feed.
              </Muted>
            </Card>
          ) : (
            photos.map((photo, index) => {
              const uri = mediaUrl(photo.storage_path);
              return (
                <Card key={photo.id}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.photoIndex}>Photo {index + 1} of {photos.length}</Text>
                    {canEdit ? (
                      <View style={styles.orderActions}>
                        <Pressable
                          onPress={() => void movePhoto(index, -1)}
                          disabled={busy || index === 0}
                          style={[styles.smallBtn, (busy || index === 0) && styles.smallBtnDisabled]}
                        >
                          <Text style={styles.smallBtnText}>↑ Up</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void movePhoto(index, 1)}
                          disabled={busy || index === photos.length - 1}
                          style={[
                            styles.smallBtn,
                            (busy || index === photos.length - 1) && styles.smallBtnDisabled,
                          ]}
                        >
                          <Text style={styles.smallBtnText}>↓ Down</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  {uri ? <Image source={{ uri }} style={styles.preview} contentFit="cover" /> : null}

                  <TextInput
                    style={styles.captionInput}
                    placeholder="Optional photo caption"
                    placeholderTextColor={colors.muted}
                    value={photoCaptions[photo.id] ?? ""}
                    onChangeText={(text) =>
                      setPhotoCaptions((prev) => ({ ...prev, [photo.id]: text }))
                    }
                    editable={canEdit && !busy}
                  />

                  {canEdit ? (
                    <View style={styles.buttonRow}>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Save caption"
                          tone="ghost"
                          busy={busy}
                          onPress={() => void savePhotoCaption(photo)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Replace"
                          tone="ghost"
                          busy={busy}
                          onPress={() => void replacePhoto(photo)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Delete"
                          tone="danger"
                          busy={busy}
                          onPress={() => confirmDeletePhoto(photo)}
                        />
                      </View>
                    </View>
                  ) : null}
                </Card>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  countBadgeText: { fontSize: 12, fontWeight: "700", color: colors.purpleDark },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionLabel: { fontSize: 15, fontWeight: "700", color: colors.ink },
  warnTitle: { fontSize: 15, fontWeight: "700", color: colors.danger },
  buttonRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
  photoIndex: { fontSize: 13, fontWeight: "700", color: colors.ink },
  orderActions: { flexDirection: "row", gap: 6 },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.purpleSoft,
  },
  smallBtnDisabled: { opacity: 0.4 },
  smallBtnText: { fontSize: 12, fontWeight: "700", color: colors.purpleDark },
  preview: { width: "100%", height: 220, borderRadius: 12, backgroundColor: colors.purpleSoft },
  captionInput: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.ink,
    fontSize: 14,
  },
});

