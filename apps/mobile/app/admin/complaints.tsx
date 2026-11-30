import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type ComplaintRow = {
  id: string;
  created_by: string;
  created_by_name: string;
  created_by_role: string | null;
  target_type: string;
  target_id: string | null;
  target_label: string | null;
  body: string;
  status: "open" | "resolved" | "dismissed";
  resolution: string | null;
  admin_notes: string | null;
  resolved_at: string | null;
  created_at: string;
};

type ReviewRow = {
  id: string;
  yatra_id: string;
  yatra_name: string;
  organiser_id: string;
  organiser_name: string;
  user_id: string;
  traveller_name: string;
  rating: number;
  body: string | null;
  status: string;
  removed_reason: string | null;
  moderated_at: string | null;
  created_at: string;
};

type SectionTab = "complaints" | "reviews" | "galleries";
type ComplaintFilter = "all" | "open" | "organiser" | "traveller" | "resolved" | "dismissed";

export default function ComplaintsAndModerationScreen() {
  const [section, setSection] = useState<SectionTab>("complaints");
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [complaintFilter, setComplaintFilter] = useState<ComplaintFilter>("all");
  const [adminNotes, setAdminNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [complaintModal, setComplaintModal] = useState<{
    row: ComplaintRow;
    action: "resolved" | "dismissed";
  } | null>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRow | null>(null);
  const [detailNote, setDetailNote] = useState("");
  const [removingReview, setRemovingReview] = useState<ReviewRow | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [cRows, rRows] = await Promise.all([
        rpc<ComplaintRow[]>("admin_list_complaints"),
        rpc<ReviewRow[]>("admin_list_reviews"),
      ]);
      setComplaints(cRows ?? []);
      setReviews(rRows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load moderation queue.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visibleComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (complaintFilter === "all") return true;
      if (complaintFilter === "organiser") return c.target_type === "organiser";
      if (complaintFilter === "traveller") return c.target_type === "traveller" || c.target_type === "user";
      return c.status === complaintFilter;
    });
  }, [complaints, complaintFilter]);

  async function handleComplaintAction(reason: string) {
    if (!complaintModal) return;
    const { row, action } = complaintModal;
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_update_complaint", {
        p_id: row.id,
        p_status: action,
        p_resolution: reason,
        p_admin_notes: adminNotes.trim() || row.admin_notes || null,
      });
      setComplaintModal(null);
      setAdminNotes("");
      setMessage(`Complaint marked ${action}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update complaint.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveNoteOnly(row: ComplaintRow) {
    if (!adminNotes.trim()) {
      setError("Enter an internal Admin note above first.");
      return;
    }
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_update_complaint", {
        p_id: row.id,
        p_status: row.status,
        p_resolution: row.resolution ?? "",
        p_admin_notes: adminNotes.trim(),
      });
      setAdminNotes("");
      setMessage("Internal Admin note saved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Admin note.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveReview(reason: string) {
    if (!removingReview) return;
    setBusyId(removingReview.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_remove_review", { p_review_id: removingReview.id, p_reason: reason });
      setRemovingReview(null);
      setMessage("Review hidden and moderation history preserved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove review.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmRestoreReview(review: ReviewRow) {
    Alert.alert("Restore review?", "Restore this hidden review to published status?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Restore",
        onPress: () =>
          void (async () => {
            setBusyId(review.id);
            setError(null);
            try {
              await rpc("admin_restore_review", {
                p_review_id: review.id,
                p_reason: "Restored by admin",
              });
              setMessage("Review restored.");
              await load(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not restore review.");
            } finally {
              setBusyId(null);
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
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>

        <Title>Complaints & moderation</Title>

        <View style={styles.tabRow}>
          {(
            [
              ["complaints", `Complaints (${complaints.length})`],
              ["reviews", `Reviews (${reviews.length})`],
              ["galleries", "Photo galleries"],
            ] as [SectionTab, string][]
          ).map(([key, label]) => {
            const active = section === key;
            return (
              <Pressable
                key={key}
                onPress={() => setSection(key)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && complaints.length === 0 && reviews.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading moderation items…</Muted>
          </Card>
        ) : null}

        {section === "complaints" ? (
          <>
            <Field
              label="Internal Admin note (optional when resolving/dismissing)"
              value={adminNotes}
              onChangeText={setAdminNotes}
              placeholder="Internal investigation notes..."
              multiline
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(
                [
                  ["all", "All"],
                  ["open", "Open"],
                  ["organiser", "Against organisers"],
                  ["traveller", "Against travellers"],
                  ["resolved", "Resolved"],
                  ["dismissed", "Dismissed"],
                ] as [ComplaintFilter, string][]
              ).map(([key, label]) => {
                const active = complaintFilter === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setComplaintFilter(key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {visibleComplaints.length === 0 ? (
              <Card>
                <Muted>No complaints match this filter.</Muted>
              </Card>
            ) : (
              visibleComplaints.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <Card key={item.id}>
                    <Pressable
                      onPress={() => {
                        setSelectedComplaint(item);
                        setDetailNote(item.admin_notes ?? "");
                      }}
                      style={{ gap: 6 }}
                    >
                      <View style={styles.cardTop}>
                        <Text style={styles.itemTitle}>
                          {item.target_type}
                          {item.target_label ? `: ${item.target_label}` : ""}
                        </Text>
                        <Pill label={item.status} />
                      </View>
                      <Muted>
                        Submitted by {item.created_by_name} ({item.created_by_role ?? "user"}) ·{" "}
                        {item.created_at.slice(0, 10)}
                      </Muted>
                      <Text style={styles.bodyText}>{item.body}</Text>
                      {item.resolution ? <Muted>Resolution: {item.resolution}</Muted> : null}
                      {item.admin_notes ? <Muted>Admin notes: {item.admin_notes}</Muted> : null}
                      {item.resolved_at ? (
                        <Muted>Handled at: {item.resolved_at.slice(0, 16).replace("T", " ")}</Muted>
                      ) : null}
                      <Text style={styles.inspectLink}>Tap to inspect details →</Text>
                    </Pressable>

                    <View style={styles.actionRow}>
                      {item.status === "open" ? (
                        <>
                          <View style={{ flex: 1 }}>
                            <Button
                              label="Resolve"
                              tone="ghost"
                              busy={isBusy}
                              onPress={() => setComplaintModal({ row: item, action: "resolved" })}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              label="Dismiss"
                              tone="danger"
                              busy={isBusy}
                              onPress={() => setComplaintModal({ row: item, action: "dismissed" })}
                            />
                          </View>
                        </>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Save note"
                          tone="ghost"
                          busy={isBusy}
                          onPress={() => void saveNoteOnly(item)}
                        />
                      </View>
                    </View>
                  </Card>
                );
              })
            )}
          </>
        ) : null}

        {section === "reviews" ? (
          reviews.length === 0 ? (
            <Card>
              <Muted>No reviews posted yet.</Muted>
            </Card>
          ) : (
            reviews.map((review) => {
              const isBusy = busyId === review.id;
              return (
                <Card key={review.id}>
                  <View style={styles.cardTop}>
                    <Text style={styles.itemTitle}>
                      {review.rating} ★ · {review.organiser_name}
                    </Text>
                    <Pill label={review.status} />
                  </View>
                  <Muted>
                    {review.yatra_name} · by {review.traveller_name} · {review.created_at.slice(0, 10)}
                  </Muted>
                  <Muted>{review.body || "No written review"}</Muted>
                  {review.removed_reason ? <Muted>Removal reason: {review.removed_reason}</Muted> : null}
                  {review.status !== "hidden" ? (
                    <Button
                      label="Remove review"
                      tone="danger"
                      busy={isBusy}
                      onPress={() => setRemovingReview(review)}
                    />
                  ) : (
                    <Button
                      label="Restore review"
                      tone="ghost"
                      busy={isBusy}
                      onPress={() => confirmRestoreReview(review)}
                    />
                  )}
                </Card>
              );
            })
          )
        ) : null}

        {section === "galleries" ? (
          <Card>
            <Text style={styles.itemTitle}>Post-Yatra Photo Gallery Moderation</Text>
            <Muted>
              Inspect organiser-published photo galleries, view full-size individual photos, and hide or restore content with an audited moderation reason.
            </Muted>
            <Button label="Open photo gallery moderator →" onPress={() => router.push("/admin/galleries")} />
          </Card>
        ) : null}
      </ScrollView>

      <Modal
        visible={Boolean(selectedComplaint)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedComplaint(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.cardTop}>
              <Text style={styles.itemTitle}>Complaint details</Text>
              <Pressable onPress={() => setSelectedComplaint(null)} hitSlop={8}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
            {selectedComplaint ? (
              <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10 }}>
                <View style={styles.cardTop}>
                  <Text style={styles.itemTitle}>
                    {selectedComplaint.target_type}
                    {selectedComplaint.target_label ? `: ${selectedComplaint.target_label}` : ""}
                  </Text>
                  <Pill label={selectedComplaint.status} />
                </View>
                <Muted>
                  Reporter: {selectedComplaint.created_by_name} ({selectedComplaint.created_by_role ?? "user"})
                </Muted>
                <Muted>Submitted: {selectedComplaint.created_at.slice(0, 19).replace("T", " ")} UTC</Muted>
                <Text style={styles.bodyText}>{selectedComplaint.body}</Text>
                {selectedComplaint.resolution ? (
                  <Muted>Resolution: {selectedComplaint.resolution}</Muted>
                ) : null}
                {selectedComplaint.resolved_at ? (
                  <Muted>
                    Handled: {selectedComplaint.resolved_at.slice(0, 19).replace("T", " ")} UTC
                  </Muted>
                ) : null}

                {selectedComplaint.target_id &&
                ["organiser", "traveller", "user", "yatra"].includes(selectedComplaint.target_type) ? (
                  <Button
                    label={`Inspect ${selectedComplaint.target_type} →`}
                    tone="ghost"
                    onPress={() => {
                      const target = selectedComplaint;
                      setSelectedComplaint(null);
                      if (target.target_type === "organiser") {
                        router.push({ pathname: "/admin/organiser/[id]", params: { id: target.target_id! } });
                      } else if (target.target_type === "yatra") {
                        router.push({ pathname: "/admin/yatra/[id]", params: { id: target.target_id! } });
                      } else {
                        router.push({ pathname: "/admin/traveller/[id]", params: { id: target.target_id! } });
                      }
                    }}
                  />
                ) : null}

                <Field
                  label="Internal Admin notes"
                  value={detailNote}
                  onChangeText={setDetailNote}
                  placeholder="Add internal investigation notes..."
                  multiline
                />
                <Button
                  label="Save internal notes"
                  tone="ghost"
                  busy={busyId === selectedComplaint.id}
                  onPress={() =>
                    void (async () => {
                      const target = selectedComplaint;
                      setBusyId(target.id);
                      setError(null);
                      try {
                        await rpc("admin_update_complaint", {
                          p_id: target.id,
                          p_status: target.status,
                          p_resolution: target.resolution ?? "",
                          p_admin_notes: detailNote.trim() || null,
                        });
                        setMessage("Internal Admin notes saved.");
                        setSelectedComplaint(null);
                        await load(true);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not save Admin notes.");
                      } finally {
                        setBusyId(null);
                      }
                    })()
                  }
                />
                {selectedComplaint.status === "open" ? (
                  <View style={styles.actionRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Resolve"
                        onPress={() => {
                          const target = selectedComplaint;
                          setAdminNotes(detailNote);
                          setSelectedComplaint(null);
                          setComplaintModal({ row: target, action: "resolved" });
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Dismiss"
                        tone="danger"
                        onPress={() => {
                          const target = selectedComplaint;
                          setAdminNotes(detailNote);
                          setSelectedComplaint(null);
                          setComplaintModal({ row: target, action: "dismissed" });
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <ReasonModal
        visible={Boolean(complaintModal)}
        title={complaintModal?.action === "dismissed" ? "Dismiss complaint?" : "Resolve complaint?"}
        subtitle="Record the resolution reason and timestamp in the Admin audit trail."
        label="Resolution reason *"
        placeholder="Describe action taken or why dismissed..."
        confirmLabel={complaintModal?.action === "dismissed" ? "Dismiss" : "Resolve"}
        tone={complaintModal?.action === "dismissed" ? "danger" : "primary"}
        busy={Boolean(complaintModal && busyId === complaintModal.row.id)}
        onCancel={() => setComplaintModal(null)}
        onConfirm={(reason) => void handleComplaintAction(reason)}
      />

      <ReasonModal
        visible={Boolean(removingReview)}
        title="Remove review?"
        subtitle="The review is hidden from public views and ratings while preserving moderation history."
        label="Removal reason *"
        placeholder="e.g. Abusive language or spam"
        confirmLabel="Remove review"
        busy={Boolean(removingReview && busyId === removingReview.id)}
        onCancel={() => setRemovingReview(null)}
        onConfirm={(reason) => void handleRemoveReview(reason)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabPillActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  tabText: { fontSize: 13, fontWeight: "700", color: colors.ink },
  tabTextActive: { color: colors.white },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, flex: 1, textTransform: "capitalize" },
  bodyText: { fontSize: 14, color: colors.ink, lineHeight: 20 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
  inspectLink: { fontSize: 13, fontWeight: "700", color: colors.purple, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 12, 32, 0.56)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 12,
  },
  closeText: { fontSize: 14, fontWeight: "700", color: colors.purple },
});
