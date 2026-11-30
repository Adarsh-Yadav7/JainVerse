import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type GalleryStatus = "draft" | "published" | "hidden";

type GalleryItem = {
  id: string;
  yatra_id: string;
  organiser_id: string;
  caption: string | null;
  status: GalleryStatus;
  published_at: string | null;
  yatra_name: string;
  organiser_name: string;
  photos: { id: string; storage_path: string; caption: string | null }[];
};

const FILTERS: ("all" | GalleryStatus)[] = ["all", "published", "draft", "hidden"];

export default function AdminGalleriesScreen() {
  const [rows, setRows] = useState<GalleryItem[]>([]);
  const [filter, setFilter] = useState<"all" | GalleryStatus>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data: galleries, error: gErr } = await supabase
        .from("organiser_yatra_galleries")
        .select("id, yatra_id, organiser_id, caption, status, published_at")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (gErr) throw gErr;

      const list = (galleries ?? []) as {
        id: string;
        yatra_id: string;
        organiser_id: string;
        caption: string | null;
        status: GalleryStatus;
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
          .select("id, gallery_id, storage_path, caption, sort_order")
          .in("gallery_id", galIds)
          .order("sort_order", { ascending: true }),
      ]);

      const yatraById = new Map((yatrasRes.data ?? []).map((y) => [y.id as string, y.name as string]));
      const orgById = new Map((orgsRes.data ?? []).map((o) => [o.id as string, o.organiser_name as string]));
      const photosByGal = new Map<string, { id: string; storage_path: string; caption: string | null }[]>();

      for (const p of photosRes.data ?? []) {
        const gid = p.gallery_id as string;
        const arr = photosByGal.get(gid) ?? [];
        arr.push({
          id: p.id as string,
          storage_path: p.storage_path as string,
          caption: (p.caption as string | null) ?? null,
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

  async function setGalleryStatus(item: GalleryItem, nextStatus: GalleryStatus) {
    setBusyId(item.id);
    setError(null);
    setMessage(null);
    try {
      const { error: updErr } = await supabase
        .from("organiser_yatra_galleries")
        .update({ status: nextStatus })
        .eq("id", item.id);
      if (updErr) throw updErr;
      setMessage(`Gallery for "${item.yatra_name}" marked ${nextStatus}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update gallery.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmStatusChange(item: GalleryItem, nextStatus: GalleryStatus) {
    Alert.alert(
      nextStatus === "hidden" ? "Hide gallery?" : "Publish gallery?",
      nextStatus === "hidden"
        ? `Hide "${item.yatra_name}" photos from the Home feed and organiser profile?`
        : `Reinstate and publish "${item.yatra_name}" photos?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextStatus === "hidden" ? "Hide" : "Publish",
          style: nextStatus === "hidden" ? "destructive" : "default",
          onPress: () => void setGalleryStatus(item, nextStatus),
        },
      ],
    );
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
          Review organiser post-Yatra galleries. Hidden galleries are removed from public feeds and cannot be republished by the organiser.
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
            <Muted>Organiser post-Yatra photo galleries will appear here once uploaded.</Muted>
          </Card>
        ) : (
          visible.map((item) => (
            <Card key={item.id}>
              <View style={styles.cardTop}>
                <Text style={styles.yatraTitle}>{item.yatra_name}</Text>
                <Pill label={item.status} />
              </View>
              <Muted>
                By {item.organiser_name} · {item.photos.length}/10 photos
              </Muted>
              {item.caption ? <Muted>{item.caption}</Muted> : null}

              {item.photos.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
                  {item.photos.map((photo) => {
                    const uri = mediaUrl(photo.storage_path);
                    return uri ? (
                      <Image key={photo.id} source={{ uri }} style={styles.thumb} contentFit="cover" />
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
                      busy={busyId === item.id}
                      onPress={() => confirmStatusChange(item, "hidden")}
                    />
                  </View>
                ) : (
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Reinstate & publish"
                      busy={busyId === item.id}
                      onPress={() => confirmStatusChange(item, "published")}
                    />
                  </View>
                )}
              </View>
            </Card>
          ))
        )}
      </ScrollView>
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
  thumb: { width: 92, height: 92, borderRadius: 10, backgroundColor: colors.purpleSoft },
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
});

