import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { CloseIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
  AdminFilterSheet,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminScreen,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type ComplaintRow = {
  id: string;
  created_by: string;
  created_by_name: string;
  created_by_role: string | null;
  target_type: string;
  target_id: string | null;
  target_label: string | null;
  body: string;
  status: string;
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
type ComplaintStatusFilter = "all" | "open" | "under_review" | "resolved" | "dismissed";
type ComplaintTargetFilter = "all" | "organiser" | "traveller";

export default function AdminComplaintsAndModerationScreen() {
  const [section, setSection] = useState<SectionTab>("complaints");
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [complaintFilter, setComplaintFilter] = useState<ComplaintStatusFilter>("all");
  const [targetFilter, setTargetFilter] = useState<ComplaintTargetFilter>("all");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [adminNotes, setAdminNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [complaintDialog, setComplaintDialog] = useState<{
    row: ComplaintRow;
    action: "resolved" | "dismissed";
  } | null>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRow | null>(null);
  const [detailNote, setDetailNote] = useState("");

  const [reviewDialog, setReviewDialog] = useState<{
    review: ReviewRow;
    mode: "remove" | "restore";
  } | null>(null);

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
      const sOk = complaintFilter === "all" || c.status === complaintFilter;
      const tOk =
        targetFilter === "all" ||
        (targetFilter === "organiser" && c.target_type === "organiser") ||
        (targetFilter === "traveller" &&
          (c.target_type === "traveller" || c.target_type === "user"));
      return sOk && tOk;
    });
  }, [complaints, complaintFilter, targetFilter]);

  async function handleComplaintAction(reason: string) {
    if (!complaintDialog) return;
    const { row, action } = complaintDialog;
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
      setComplaintDialog(null);
      setAdminNotes("");
      setMessage(`Complaint marked ${action}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update complaint.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveNoteOnly(row: ComplaintRow, noteText: string) {
    if (!noteText.trim()) {
      setError("Enter an internal Admin note first.");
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
        p_admin_notes: noteText.trim(),
      });
      setAdminNotes("");
      setSelectedComplaint(null);
      setMessage("Internal Admin note saved.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Admin note.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewAction(reason: string) {
    if (!reviewDialog) return;
    const { review, mode } = reviewDialog;
    setBusyId(review.id);
    setError(null);
    setMessage(null);
    try {
      if (mode === "remove") {
        await rpc("admin_remove_review", { p_review_id: review.id, p_reason: reason });
        setMessage("Review hidden and moderation history preserved.");
      } else {
        await rpc("admin_restore_review", {
          p_review_id: review.id,
          p_reason: reason || "Restored by admin",
        });
        setMessage("Review restored.");
      }
      setReviewDialog(null);
      await load(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not ${mode === "remove" ? "remove" : "restore"} review.`,
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Complaints & moderation", showUtilityActions: true }}
      header={
        <AdminPageHeader
          title="Complaints & moderation"
          subtitle="Inspect complaints, moderate reviews, and audit gallery actions."
        />
      }
    >

      <AdminFilterBar
        value={section}
        onChange={setSection}
        options={[
          { key: "complaints", label: "Complaints", count: complaints.length },
          { key: "reviews", label: "Reviews", count: reviews.length },
          { key: "galleries", label: "Galleries" },
        ]}
      />

      <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
      {error && (complaints.length > 0 || reviews.length > 0) ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      {loading && complaints.length === 0 && reviews.length === 0 ? (
        <AdminSkeleton rows={4} />
      ) : error && complaints.length === 0 && reviews.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : null}

      {section === "complaints" && !(loading && complaints.length === 0) ? (
        <>
          <AdminFilterBar
            value={complaintFilter}
            onChange={setComplaintFilter}
            options={[
              { key: "all", label: "All" },
              { key: "open", label: "Open" },
              { key: "under_review", label: "Under review" },
              { key: "resolved", label: "Resolved" },
              { key: "dismissed", label: "Dismissed" },
            ]}
            onOpenFilters={() => setFilterSheetOpen(true)}
            activeFilterCount={targetFilter === "all" ? 0 : 1}
          />

          {visibleComplaints.length === 0 ? (
            <AdminEmptyState
              title="No matching complaints"
              message="Try clearing your status or target filter."
              actionLabel={complaintFilter !== "all" || targetFilter !== "all" ? "Reset filters" : undefined}
              onAction={
                complaintFilter !== "all" || targetFilter !== "all"
                  ? () => {
                      setComplaintFilter("all");
                      setTargetFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            <View style={{ gap: 12 }}>
              {visibleComplaints.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <AdminCard key={item.id}>
                    <Pressable
                      onPress={() => {
                        setSelectedComplaint(item);
                        setDetailNote(item.admin_notes ?? "");
                      }}
                      style={{ gap: 6 }}
                    >
                      <View style={s.rowBetween}>
                        <Text
                          style={[adminType.cardHeading, { flex: 1, textTransform: "capitalize" }]}
                          numberOfLines={1}
                        >
                          {item.target_type}
                          {item.target_label ? `: ${item.target_label}` : ""}
                        </Text>
                        <AdminStatusBadge label={item.status} />
                      </View>
                      <Text style={adminType.supporting}>
                        Submitted by {item.created_by_name} ({item.created_by_role ?? "user"}) ·{" "}
                        {item.created_at.slice(0, 10)}
                      </Text>
                      <Text style={adminType.body}>{item.body}</Text>
                      {item.resolution ? (
                        <Text style={adminType.supporting}>Resolution: {item.resolution}</Text>
                      ) : null}
                      {item.admin_notes ? (
                        <Text style={adminType.supporting}>Admin notes: {item.admin_notes}</Text>
                      ) : null}
                      {item.resolved_at ? (
                        <Text style={adminType.supporting}>
                          Handled: {item.resolved_at.slice(0, 16).replace("T", " ")} UTC
                        </Text>
                      ) : null}
                      <Text style={s.inspectLink}>Inspect details & notes →</Text>
                    </Pressable>

                    {item.status === "open" || item.status === "under_review" ? (
                      <View style={s.actionRow}>
                        <View style={{ flex: 1 }}>
                          <AdminButton
                            label="Resolve"
                            variant="secondary"
                            size="sm"
                            busy={isBusy}
                            onPress={() => setComplaintDialog({ row: item, action: "resolved" })}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <AdminButton
                            label="Dismiss"
                            variant="destructive"
                            size="sm"
                            busy={isBusy}
                            onPress={() => setComplaintDialog({ row: item, action: "dismissed" })}
                          />
                        </View>
                      </View>
                    ) : null}
                  </AdminCard>
                );
              })}
            </View>
          )}
        </>
      ) : null}

      {section === "reviews" && !(loading && reviews.length === 0) ? (
        reviews.length === 0 ? (
          <AdminEmptyState title="No reviews posted" message="Traveller reviews appear here." />
        ) : (
          <View style={{ gap: 12 }}>
            {reviews.map((review) => {
              const isBusy = busyId === review.id;
              return (
                <AdminCard key={review.id}>
                  <View style={s.rowBetween}>
                    <Text style={[adminType.cardHeading, { flex: 1 }]} numberOfLines={1}>
                      {review.rating} ★ · {review.organiser_name}
                    </Text>
                    <AdminStatusBadge label={review.status} />
                  </View>
                  <Text style={adminType.supporting}>
                    {review.yatra_name} · by {review.traveller_name} ·{" "}
                    {review.created_at.slice(0, 10)}
                  </Text>
                  <Text style={adminType.body}>{review.body || "No written review"}</Text>
                  {review.removed_reason ? (
                    <Text style={adminType.supporting}>
                      Removal reason: {review.removed_reason}
                    </Text>
                  ) : null}
                  {review.status !== "hidden" ? (
                    <AdminButton
                      label="Remove review"
                      variant="destructive"
                      size="sm"
                      busy={isBusy}
                      onPress={() => setReviewDialog({ review, mode: "remove" })}
                    />
                  ) : (
                    <AdminButton
                      label="Restore review"
                      variant="secondary"
                      size="sm"
                      busy={isBusy}
                      onPress={() => setReviewDialog({ review, mode: "restore" })}
                    />
                  )}
                </AdminCard>
              );
            })}
          </View>
        )
      ) : null}

      {section === "galleries" ? (
        <AdminCard>
          <Text style={adminType.cardHeading}>Post-Trip Photo Gallery Moderation</Text>
          <Text style={adminType.supporting}>
            Inspect organiser-published photo galleries, view full-size individual photos, and hide or restore content with an audited moderation reason.
          </Text>
          <AdminButton
            label="Open photo gallery moderator"
            onPress={() => router.push("/admin/galleries")}
          />
        </AdminCard>
      ) : null}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Filter complaints"
        onReset={() => {
          setComplaintFilter("all");
          setTargetFilter("all");
        }}
        onClose={() => setFilterSheetOpen(false)}
        groups={[
          {
            title: "Target entity",
            allowClear: false,
            selected: targetFilter,
            onSelect: (k) => {
              if (k) setTargetFilter(k as ComplaintTargetFilter);
            },
            options: [
              { key: "all", label: "All targets" },
              { key: "organiser", label: "Against organisers" },
              { key: "traveller", label: "Against travellers" },
            ],
          },
        ]}
      />

      {/* Complaint Details Modal */}
      <Modal
        visible={Boolean(selectedComplaint)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedComplaint(null)}
      >
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedComplaint(null)} />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.rowBetween}>
              <Text style={adminType.sectionHeading}>Complaint details</Text>
              <Pressable onPress={() => setSelectedComplaint(null)} hitSlop={8}>
                <CloseIcon color={adminColors.mutedForeground} size={18} />
              </Pressable>
            </View>

            {selectedComplaint ? (
              <ScrollView
                style={{ maxHeight: 460 }}
                contentContainerStyle={{ gap: 10 }}
                showsVerticalScrollIndicator={false}
              >
                <View style={s.rowBetween}>
                  <Text
                    style={[adminType.cardHeading, { flex: 1, textTransform: "capitalize" }]}
                  >
                    {selectedComplaint.target_type}
                    {selectedComplaint.target_label ? `: ${selectedComplaint.target_label}` : ""}
                  </Text>
                  <AdminStatusBadge label={selectedComplaint.status} />
                </View>
                <Text style={adminType.supporting}>
                  Reporter: {selectedComplaint.created_by_name} (
                  {selectedComplaint.created_by_role ?? "user"})
                </Text>
                <Text style={adminType.supporting}>
                  Submitted: {selectedComplaint.created_at.slice(0, 19).replace("T", " ")} UTC
                </Text>
                <Text style={adminType.body}>{selectedComplaint.body}</Text>
                {selectedComplaint.resolution ? (
                  <Text style={adminType.supporting}>
                    Resolution: {selectedComplaint.resolution}
                  </Text>
                ) : null}

                {selectedComplaint.target_id &&
                ["organiser", "traveller", "user", "yatra"].includes(
                  selectedComplaint.target_type,
                ) ? (
                  <AdminButton
                    label={`Inspect ${selectedComplaint.target_type === "yatra" ? "Trip" : selectedComplaint.target_type}`}
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      const target = selectedComplaint;
                      setSelectedComplaint(null);
                      if (target.target_type === "organiser") {
                        router.push({
                          pathname: "/admin/organiser/[id]",
                          params: { id: target.target_id! },
                        });
                      } else if (target.target_type === "yatra") {
                        router.push({
                          pathname: "/admin/yatra/[id]",
                          params: { id: target.target_id! },
                        });
                      } else {
                        router.push({
                          pathname: "/admin/traveller/[id]",
                          params: { id: target.target_id! },
                        });
                      }
                    }}
                  />
                ) : null}

                <AdminInput
                  label="Internal Admin notes"
                  value={detailNote}
                  onChangeText={setDetailNote}
                  placeholder="Add internal investigation notes..."
                  multiline
                />
                <AdminButton
                  label="Save internal notes"
                  variant="outline"
                  size="sm"
                  busy={busyId === selectedComplaint.id}
                  onPress={() => void saveNoteOnly(selectedComplaint, detailNote)}
                />

                {selectedComplaint.status === "open" ||
                selectedComplaint.status === "under_review" ? (
                  <View style={s.actionRow}>
                    <View style={{ flex: 1 }}>
                      <AdminButton
                        label="Resolve"
                        size="sm"
                        onPress={() => {
                          const target = selectedComplaint;
                          setAdminNotes(detailNote);
                          setSelectedComplaint(null);
                          setComplaintDialog({ row: target, action: "resolved" });
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AdminButton
                        label="Dismiss"
                        variant="destructive"
                        size="sm"
                        onPress={() => {
                          const target = selectedComplaint;
                          setAdminNotes(detailNote);
                          setSelectedComplaint(null);
                          setComplaintDialog({ row: target, action: "dismissed" });
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>

      <AdminConfirmationDialog
        visible={Boolean(complaintDialog)}
        title={
          complaintDialog?.action === "dismissed"
            ? "Dismiss complaint?"
            : "Resolve complaint?"
        }
        subtitle="Record the resolution reason and timestamp in the Admin audit trail."
        confirmLabel={complaintDialog?.action === "dismissed" ? "Dismiss" : "Resolve"}
        tone={complaintDialog?.action === "dismissed" ? "destructive" : "primary"}
        withReason
        reasonRequired
        reasonLabel="Resolution reason *"
        reasonPlaceholder="Describe action taken or why dismissed..."
        busy={Boolean(complaintDialog && busyId === complaintDialog.row.id)}
        onCancel={() => setComplaintDialog(null)}
        onConfirm={(reason) => void handleComplaintAction(reason)}
      />

      <AdminConfirmationDialog
        visible={Boolean(reviewDialog)}
        title={reviewDialog?.mode === "remove" ? "Remove review?" : "Restore review?"}
        subtitle={
          reviewDialog?.mode === "remove"
            ? "The review is hidden from public views and ratings while preserving moderation history."
            : "Restore this hidden review to published status?"
        }
        confirmLabel={reviewDialog?.mode === "remove" ? "Remove review" : "Restore"}
        tone={reviewDialog?.mode === "remove" ? "destructive" : "primary"}
        withReason={reviewDialog?.mode === "remove"}
        reasonRequired={reviewDialog?.mode === "remove"}
        reasonLabel="Removal reason *"
        reasonPlaceholder="e.g. Abusive language or spam"
        busy={Boolean(reviewDialog && busyId === reviewDialog.review.id)}
        onCancel={() => setReviewDialog(null)}
        onConfirm={(reason) => void handleReviewAction(reason)}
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
  inspectLink: {
    fontFamily: adminFonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: adminColors.primary,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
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
});
