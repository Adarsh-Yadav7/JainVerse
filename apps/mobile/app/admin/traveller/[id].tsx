import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { StorageImage } from "@/src/components/StorageImage";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminAvatar,
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminScreen,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type TravellerDetail = {
  traveller: {
    id: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    photo_path: string | null;
    is_active: boolean;
    account_status: string;
    blocked_reason: string | null;
    blocked_at: string | null;
    home_city: string | null;
    age_years: number | null;
    occupation_category: string | null;
    occupation_detail: string | null;
    profile_completed_at: string | null;
    created_at: string;
  };
  bookings: {
    id: string;
    yatra_id: string;
    yatra_name: string;
    departure_date: string;
    status: string;
    amount: number | null;
    payment_status: string | null;
    receipt_number: string | null;
    created_at: string;
  }[];
  interests: {
    id: string;
    yatra_id: string;
    yatra_name: string;
    status: string;
    rejection_reason: string | null;
    created_at: string;
  }[];
  complaints: {
    id: string;
    relation: string;
    target_type: string;
    body: string;
    status: string;
    resolution: string | null;
    created_at: string;
  }[];
};

type TabKey = "bookings" | "interests" | "complaints";

export default function AdminTravellerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<TravellerDetail | null>(null);
  const [tab, setTab] = useState<TabKey>("bookings");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState<"block" | "unblock" | null>(null);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await rpc<TravellerDetail>("admin_get_traveller_detail", { p_user_id: id });
        setDetail(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load traveller.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function executeBlockAction(reason: string) {
    if (!id || !confirmMode) return;
    const blocking = confirmMode === "block";
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_set_user_block", {
        p_user_id: id,
        p_blocked: blocking,
        p_reason: blocking ? reason : null,
      });
      setConfirmMode(null);
      setMessage(
        blocking
          ? "Traveller blocked. Existing bookings and payment records have been preserved."
          : "Traveller unblocked.",
      );
      await load(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not ${blocking ? "block" : "unblock"} traveller.`,
      );
    } finally {
      setBusy(false);
    }
  }

  const user = detail?.traveller;
  const isActive = user ? user.is_active && user.account_status === "active" : true;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: user?.full_name || "Traveller profile" }}
      header={
        <AdminPageHeader
          title={user?.full_name || "Traveller profile"}
          subtitle={
            user
              ? `${user.home_city || "No city"} · Joined ${user.created_at.slice(0, 10)}`
              : "Loading traveller record..."
          }
        />
      }
    >

      {loading && !detail ? (
        <AdminSkeleton variant="detail" />
      ) : !user ? (
        <AdminErrorState message={error ?? "Traveller not found."} onRetry={() => void load()} />
      ) : (
        <>
          <AdminCard>
            <View style={s.profileTop}>
              <Pressable
                onPress={() => {
                  if (user.photo_path) setPhotoPreviewOpen(true);
                }}
                disabled={!user.photo_path}
                accessibilityRole={user.photo_path ? "button" : undefined}
                accessibilityLabel={user.photo_path ? "View traveller profile photo" : undefined}
              >
                <AdminAvatar
                  name={user.full_name || "Traveller"}
                  path={user.photo_path}
                  size={50}
                />
              </Pressable>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={s.badgeRow}>
                  <AdminStatusBadge label={isActive ? "Active" : user.account_status} />
                  <AdminStatusBadge
                    label={user.profile_completed_at ? "Profile complete" : "Incomplete"}
                    tone={user.profile_completed_at ? "neutral" : "warning"}
                  />
                </View>
                <Text style={adminType.supporting}>
                  Age: {user.age_years ?? "—"} · Occupation: {user.occupation_category || "—"}
                  {user.occupation_detail ? ` (${user.occupation_detail})` : ""}
                </Text>
              </View>
            </View>

            <View style={{ gap: 3 }}>
              <Text style={adminType.supporting}>Mobile: {user.phone || "—"}</Text>
              <Text style={adminType.supporting}>Email: {user.email || "—"}</Text>
            </View>

            {isActive ? (
              <AdminButton
                label="Block traveller"
                variant="destructive"
                size="sm"
                busy={busy}
                onPress={() => setConfirmMode("block")}
              />
            ) : (
              <AdminButton
                label="Unblock traveller"
                variant="secondary"
                size="sm"
                busy={busy}
                onPress={() => setConfirmMode("unblock")}
              />
            )}
          </AdminCard>

          {!isActive && user.blocked_reason ? (
            <AdminBanner
              tone="destructive"
              message={`Blocked: ${user.blocked_reason}${user.blocked_at ? ` (${user.blocked_at.slice(0, 16).replace("T", " ")})` : ""}`}
            />
          ) : null}

          <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
          <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />

          <AdminFilterBar
            value={tab}
            onChange={setTab}
            options={[
              { key: "bookings", label: "Bookings", count: detail.bookings.length },
              { key: "interests", label: "Interests", count: detail.interests.length },
              { key: "complaints", label: "Complaints", count: detail.complaints.length },
            ]}
          />

          {tab === "bookings" ? (
            detail.bookings.length === 0 ? (
              <AdminEmptyState title="No bookings yet" message="Trip bookings appear here." />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.bookings.map((b) => (
                  <Pressable
                    key={b.id}
                    onPress={() =>
                      router.push({ pathname: "/admin/yatra/[id]", params: { id: b.yatra_id } })
                    }
                  >
                    <AdminCard>
                      <View style={s.rowBetween}>
                        <Text style={[adminType.cardHeading, { flex: 1 }]}>{b.yatra_name}</Text>
                        <AdminStatusBadge label={b.status} />
                      </View>
                      <Text style={adminType.supporting}>
                        Departure {b.departure_date} · ₹{Number(b.amount ?? 0).toLocaleString("en-IN")} ·{" "}
                        {b.payment_status ?? "—"}
                      </Text>
                      <Text style={adminType.supporting}>Receipt: {b.receipt_number || "—"}</Text>
                    </AdminCard>
                  </Pressable>
                ))}
              </View>
            )
          ) : null}

          {tab === "interests" ? (
            detail.interests.length === 0 ? (
              <AdminEmptyState
                title="No interest requests"
                message="Trip interest requests appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.interests.map((ir) => (
                  <AdminCard key={ir.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>{ir.yatra_name}</Text>
                      <AdminStatusBadge label={ir.status} />
                    </View>
                    <Text style={adminType.supporting}>
                      Requested {ir.created_at.slice(0, 10)}
                    </Text>
                    {ir.rejection_reason ? (
                      <Text style={adminType.supporting}>Rejection note: {ir.rejection_reason}</Text>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}

          {tab === "complaints" ? (
            detail.complaints.length === 0 ? (
              <AdminEmptyState
                title="No complaints"
                message="No complaints submitted by or against this traveller."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.complaints.map((c) => (
                  <AdminCard key={c.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>
                        {c.relation === "against" ? "Against traveller" : "Submitted by traveller"} (
                        {c.target_type})
                      </Text>
                      <AdminStatusBadge label={c.status} />
                    </View>
                    <Text style={adminType.body}>{c.body}</Text>
                    {c.resolution ? (
                      <Text style={adminType.supporting}>Resolution: {c.resolution}</Text>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}
        </>
      )}

      <Modal
        visible={photoPreviewOpen && Boolean(user?.photo_path)}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoPreviewOpen(false)}
      >
        <Pressable style={s.photoBackdrop} onPress={() => setPhotoPreviewOpen(false)}>
          <View style={s.photoModalCard}>
            <StorageImage
              path={user?.photo_path}
              style={s.photoFull}
              contentFit="contain"
              fallback={<Text style={adminType.supporting}>Profile photo unavailable.</Text>}
            />
            <AdminButton
              label="Close"
              variant="outline"
              size="sm"
              onPress={() => setPhotoPreviewOpen(false)}
            />
          </View>
        </Pressable>
      </Modal>

      <AdminConfirmationDialog
        visible={Boolean(confirmMode)}
        title={confirmMode === "block" ? "Block traveller?" : "Unblock traveller?"}
        subtitle={
          confirmMode === "block"
            ? "Blocking prevents login, new interest requests, and bookings. Existing bookings and payments remain preserved."
            : `Restore login and booking access for ${user?.full_name || "this traveller"}?`
        }
        confirmLabel={confirmMode === "block" ? "Block traveller" : "Unblock"}
        tone={confirmMode === "block" ? "destructive" : "primary"}
        withReason={confirmMode === "block"}
        reasonRequired={confirmMode === "block"}
        reasonLabel="Blocking reason *"
        reasonPlaceholder="State the reason for blocking this traveller..."
        busy={busy}
        onCancel={() => setConfirmMode(null)}
        onConfirm={(reason) => void executeBlockAction(reason)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  profileTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  photoBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 18, 34, 0.78)",
    justifyContent: "center",
    padding: 20,
  },
  photoModalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  photoFull: {
    width: "100%",
    height: 360,
    borderRadius: 12,
    backgroundColor: "#F5F2FA",
  },
});
