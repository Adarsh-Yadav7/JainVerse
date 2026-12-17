import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  EyeOff,
  RefreshCw,
  Save,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import {
  InlineDocLink,
  LegalCheckboxRow,
} from "@/src/features/legal/LegalComponents";
import {
  fetchPhotoContentConsentStatus,
  recordPhotoContentAcceptance,
} from "@/src/features/legal/legalService";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, removeStorageFiles, rpc, uploadImage } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

const MAX_PHOTOS = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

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

function galleryStatusStyle(status: string) {
  switch (status) {
    case "published":
      return { bg: "#E8F7EF", fg: homeTheme.colors.SUCCESS };
    case "hidden":
      return { bg: "#FFF1F3", fg: "#B4233C" };
    default:
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
  }
}

export default function OrganiserGalleryScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const { profile } = useSession();

  const [yatra, setYatra] = useState<YatraMeta | null>(null);
  const [gallery, setGallery] = useState<GalleryRow | null>(null);
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [galleryCaption, setGalleryCaption] = useState("");
  const [photoCaptions, setPhotoCaptions] = useState<Record<string, string>>({});
  const [photoConsentRecorded, setPhotoConsentRecorded] = useState(false);
  const [photoConsentChecked, setPhotoConsentChecked] = useState(false);
  const [photoPolicyVersion, setPhotoPolicyVersion] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!yatraId) return;
    setLoading(true);
    setError(null);
    try {
      await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: yatraId }).catch(() => undefined);
      const [{ data: yatraData, error: yErr }, { data: galData, error: gErr }, consentInfo] = await Promise.all([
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
        fetchPhotoContentConsentStatus(yatraId).catch(() => null),
      ]);

      if (yErr) throw yErr;
      if (gErr) throw gErr;
      if (consentInfo) {
        setPhotoConsentRecorded(Boolean(consentInfo.confirmed));
        setPhotoPolicyVersion(consentInfo.policy_version ?? null);
      }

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
    if (!photoConsentRecorded && !photoConsentChecked) {
      setError(
        "Please confirm that you have permission to upload these photos and appropriate consent from identifiable people shown.",
      );
      return;
    }
    setError(null);
    setStatusMessage(null);

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.9,
    });
    if (picked.canceled || picked.assets.length === 0) return;

    const selected = picked.assets.slice(0, remainingSlots);

    setBusy(true);
    try {
      if (!photoConsentRecorded) {
        await recordPhotoContentAcceptance(yatraId);
        setPhotoConsentRecorded(true);
      }
      const targetGallery = await ensureGallery();
      const startOrder = photos.length > 0 ? Math.max(...photos.map((p) => p.sort_order)) + 1 : 0;

      for (let i = 0; i < selected.length; i += 1) {
        const asset = selected[i];
        const prepared = await prepareImageForUpload(asset, "gallery");
        const path = `gallery/${yatraId}/${Date.now()}-${i}.${prepared.ext}`;
        await uploadImage("yatra-media", path, prepared.uri, {
          base64: prepared.base64,
          skipCompression: true,
          maxBytes: MAX_FILE_BYTES,
        });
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
      quality: 0.9,
    });
    if (picked.canceled || !picked.assets[0]) return;

    const asset = picked.assets[0];

    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const prepared = await prepareImageForUpload(asset, "gallery");
      const nextPath = `gallery/${yatraId}/${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", nextPath, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
        maxBytes: MAX_FILE_BYTES,
      });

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
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, caption: nextCaption } : p)),
      );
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
      const { error: delErr } = await supabase
        .from("organiser_yatra_photos")
        .delete()
        .eq("id", photo.id);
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

  const gTone = galleryStatusStyle(gallery?.status ?? "draft");

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onScroll={onScroll}
          scrollEventThrottle={16}
        >
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
          >
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pageTitle}>Post-Yatra Photos</Text>
                {yatra ? <Text style={styles.pageSubtitle}>{yatra.name}</Text> : null}
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {photos.length}/{MAX_PHOTOS} photos
                </Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.body}>
            {loading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={styles.stateSub}>Loading gallery...</Text>
              </View>
            ) : !yatra ? (
              <View style={styles.stateCard}>
                <Text style={styles.stateSub}>Yatra not found.</Text>
              </View>
            ) : (
              <>
                {!isCompleted ? (
                  <View style={styles.warnCard}>
                    <View style={styles.warnHeaderRow}>
                      <AlertTriangle size={16} color="#92400E" strokeWidth={2.2} />
                      <Text style={styles.warnTitle}>Yatra must be completed first</Text>
                    </View>
                    <Text style={styles.warnBody}>
                      Post-Yatra photos unlock automatically once the Yatra ends and moves to the
                      Completed state after {yatra.return_date}.
                    </Text>
                    <Pressable
                      onPress={() => router.back()}
                      style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
                    >
                      <Text style={styles.secondaryBtnText}>Go back to Yatra</Text>
                    </Pressable>
                  </View>
                ) : !returnDatePassed ? (
                  <View style={styles.warnCard}>
                    <View style={styles.warnHeaderRow}>
                      <AlertTriangle size={16} color="#92400E" strokeWidth={2.2} />
                      <Text style={styles.warnTitle}>Return date not reached yet</Text>
                    </View>
                    <Text style={styles.warnBody}>
                      Return date is {yatra.return_date}. Photos unlock once the Yatra finishes on
                      or before today.
                    </Text>
                  </View>
                ) : null}

                {isHidden ? (
                  <View style={styles.dangerCard}>
                    <View style={styles.warnHeaderRow}>
                      <EyeOff size={16} color="#B4233C" strokeWidth={2.2} />
                      <Text style={styles.dangerTitle}>Hidden by admin moderation</Text>
                    </View>
                    <Text style={styles.dangerBody}>
                      This gallery has been hidden by an administrator and cannot be modified or
                      republished without admin approval.
                    </Text>
                  </View>
                ) : null}

                <View style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.sectionLabel}>Gallery Settings</Text>
                    <View style={[styles.badge, { backgroundColor: gTone.bg }]}>
                      <Text style={[styles.badgeText, { color: gTone.fg }]}>
                        {gallery?.status ?? "draft"}
                      </Text>
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={styles.fieldLabel}>Gallery note (optional)</Text>
                    <TextInput
                      style={[styles.input, styles.noteInput]}
                      value={galleryCaption}
                      onChangeText={setGalleryCaption}
                      placeholder="Share a short note about this completed Yatra"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      multiline
                      textAlignVertical="top"
                      editable={canEdit && !busy}
                    />
                  </View>

                  {canEdit ? (
                    <View style={styles.buttonRow}>
                      <Pressable
                        disabled={busy}
                        onPress={() => void saveGalleryCaption()}
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          pressed && { opacity: 0.85 },
                          busy && { opacity: 0.6 },
                        ]}
                      >
                        <Save size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                        <Text style={styles.secondaryBtnText}>Save note</Text>
                      </Pressable>

                      {gallery?.status === "published" ? (
                        <Pressable
                          disabled={busy}
                          onPress={() => void setGalleryStatus("draft")}
                          style={({ pressed }) => [
                            styles.secondaryBtn,
                            pressed && { opacity: 0.85 },
                            busy && { opacity: 0.6 },
                          ]}
                        >
                          <Text style={styles.secondaryBtnText}>Move to draft</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          disabled={busy}
                          onPress={() => void setGalleryStatus("published")}
                          style={({ pressed }) => [
                            styles.primaryBtn,
                            pressed && { opacity: 0.9 },
                            busy && { opacity: 0.6 },
                          ]}
                        >
                          <Send size={14} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                          <Text style={styles.primaryBtnText}>Publish gallery</Text>
                        </Pressable>
                      )}
                    </View>
                  ) : null}
                </View>

                {canEdit && !photoConsentRecorded ? (
                  <View style={styles.card}>
                    <Text style={styles.sectionLabel}>
                      Photo & Content Permission{photoPolicyVersion ? ` (v${photoPolicyVersion})` : ""}
                    </Text>
                    <LegalCheckboxRow
                      checked={photoConsentChecked}
                      onToggle={() => {
                        setPhotoConsentChecked((v) => !v);
                        if (error) setError(null);
                      }}
                      disabled={busy}
                      accessibilityLabel="I confirm that I have permission to upload these photos and appropriate consent from identifiable people shown"
                    >
                      <Text style={styles.consentText}>
                        I confirm that I have permission to upload these photos and appropriate consent
                        from identifiable people shown, in line with the{" "}
                        <InlineDocLink
                          label="Photo & Content Policy"
                          documentKey="photo_content_policy"
                        />
                        .
                      </Text>
                    </LegalCheckboxRow>
                  </View>
                ) : null}

                {canEdit ? (
                  <Pressable
                    disabled={busy || remainingSlots <= 0 || (!photoConsentRecorded && !photoConsentChecked)}
                    onPress={() => {
                      if (remainingSlots > 0) void pickAndUploadPhotos();
                    }}
                    style={({ pressed }) => [
                      styles.uploadBtn,
                      pressed && { opacity: 0.9 },
                      (busy || remainingSlots <= 0 || (!photoConsentRecorded && !photoConsentChecked)) && {
                        opacity: 0.6,
                      },
                    ]}
                  >
                    <UploadCloud size={17} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                    <Text style={styles.uploadBtnText}>
                      {remainingSlots > 0
                        ? `Upload photos (${remainingSlots} remaining)`
                        : "Maximum 10 photos reached"}
                    </Text>
                  </Pressable>
                ) : null}

                {statusMessage ? (
                  <View style={styles.successBox}>
                    <CheckCircle2 size={16} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
                    <Text style={styles.successText}>{statusMessage}</Text>
                  </View>
                ) : null}

                {error ? (
                  <View style={styles.errorCard}>
                    <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                {photos.length === 0 ? (
                  <View style={styles.stateCard}>
                    <View style={styles.emptyIconCircle}>
                      <Camera size={22} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={1.8} />
                    </View>
                    <Text style={styles.stateTitle}>No photos yet</Text>
                    <Text style={styles.stateSub}>
                      Upload up to {MAX_PHOTOS} JPG, PNG, or WebP photos from this completed Yatra.
                      Published photos appear on your organiser profile and the traveller Home feed.
                    </Text>
                  </View>
                ) : (
                  photos.map((photo, index) => {
                    const uri = mediaUrl(photo.storage_path);
                    return (
                      <View key={photo.id} style={styles.card}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.photoIndex}>
                            Photo {index + 1} of {photos.length}
                          </Text>
                          {canEdit ? (
                            <View style={styles.orderActions}>
                              <Pressable
                                onPress={() => void movePhoto(index, -1)}
                                disabled={busy || index === 0}
                                style={[
                                  styles.smallBtn,
                                  (busy || index === 0) && styles.smallBtnDisabled,
                                ]}
                              >
                                <ArrowUp size={13} color={homeTheme.colors.PRIMARY_PURPLE} />
                                <Text style={styles.smallBtnText}>Up</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => void movePhoto(index, 1)}
                                disabled={busy || index === photos.length - 1}
                                style={[
                                  styles.smallBtn,
                                  (busy || index === photos.length - 1) && styles.smallBtnDisabled,
                                ]}
                              >
                                <ArrowDown size={13} color={homeTheme.colors.PRIMARY_PURPLE} />
                                <Text style={styles.smallBtnText}>Down</Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>

                        {uri ? (
                          <Image source={{ uri }} style={styles.preview} contentFit="cover" />
                        ) : null}

                        <TextInput
                          style={styles.input}
                          placeholder="Optional photo caption"
                          placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                          value={photoCaptions[photo.id] ?? ""}
                          onChangeText={(text) =>
                            setPhotoCaptions((prev) => ({ ...prev, [photo.id]: text }))
                          }
                          editable={canEdit && !busy}
                        />

                        {canEdit ? (
                          <View style={styles.buttonRow}>
                            <Pressable
                              disabled={busy}
                              onPress={() => void savePhotoCaption(photo)}
                              style={({ pressed }) => [
                                styles.secondaryBtn,
                                pressed && { opacity: 0.85 },
                                busy && { opacity: 0.6 },
                              ]}
                            >
                              <Save
                                size={13}
                                color={homeTheme.colors.PRIMARY_PURPLE}
                                strokeWidth={2.2}
                              />
                              <Text style={styles.secondaryBtnText}>Save</Text>
                            </Pressable>

                            <Pressable
                              disabled={busy}
                              onPress={() => void replacePhoto(photo)}
                              style={({ pressed }) => [
                                styles.secondaryBtn,
                                pressed && { opacity: 0.85 },
                                busy && { opacity: 0.6 },
                              ]}
                            >
                              <RefreshCw
                                size={13}
                                color={homeTheme.colors.PRIMARY_PURPLE}
                                strokeWidth={2.2}
                              />
                              <Text style={styles.secondaryBtnText}>Replace</Text>
                            </Pressable>

                            <Pressable
                              disabled={busy}
                              onPress={() => confirmDeletePhoto(photo)}
                              style={({ pressed }) => [
                                styles.dangerBtn,
                                pressed && { opacity: 0.85 },
                                busy && { opacity: 0.6 },
                              ]}
                            >
                              <Trash2 size={13} color="#B4233C" strokeWidth={2.2} />
                              <Text style={styles.dangerBtnText}>Delete</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </>
            )}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/yatras");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  pageTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
  },
  countBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  countBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  warnCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: 16,
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  warnHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  warnTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: "#92400E",
  },
  warnBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: "#78350F",
  },
  dangerCard: {
    backgroundColor: "#FFF1F3",
    borderRadius: 16,
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  dangerTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: "#B4233C",
  },
  dangerBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: "#9F1239",
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 9,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  sectionLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  consentText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    textTransform: "capitalize",
  },
  fieldLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    lineHeight: 15,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  noteInput: {
    minHeight: 70,
    paddingTop: 9,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: "#FFF1F3",
    borderWidth: 1,
    borderColor: "#F9CCD6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  dangerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: "#B4233C",
  },
  uploadBtn: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  uploadBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#BDECD1",
  },
  successText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SUCCESS,
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B4233C",
  },
  photoIndex: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  orderActions: {
    flexDirection: "row",
    gap: 6,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  smallBtnDisabled: {
    opacity: 0.4,
  },
  smallBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  preview: {
    width: "100%",
    height: 210,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
});
