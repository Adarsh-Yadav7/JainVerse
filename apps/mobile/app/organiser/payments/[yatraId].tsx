import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  IndianRupee,
  RotateCcw,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Payment = {
  id: string;
  full_name: string;
  amount: number;
  status: string;
  provider: string;
  receipt_number: string | null;
  refund_requested: boolean;
  note: string | null;
  created_at: string;
  proof_path: string | null;
  transaction_reference: string | null;
  verification_status: string;
  verified_at: string | null;
  verified_by_name: string | null;
  verification_note: string | null;
  proof_deleted_at: string | null;
};

type PaymentFilter = "all" | "successful" | "failed" | "pending" | "refund";

function statusTone(status: string) {
  switch (status) {
    case "successful":
    case "verified":
      return { bg: "#E8F7EF", fg: homeTheme.colors.SUCCESS };
    case "pending":
    case "unverified":
      return { bg: "#FEF7E6", fg: "#B45309" };
    case "failed":
    case "rejected":
      return { bg: "#FFF1F3", fg: "#B4233C" };
    default:
      return { bg: "#F2EFF6", fg: homeTheme.colors.SECONDARY_TEXT };
  }
}

export default function PaymentsScreen() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Payment[]>([]);
  const [seats, setSeats] = useState("");
  const [filter, setFilter] = useState<PaymentFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofPreviewTitle, setProofPreviewTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!yatraId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [payments, yatra] = await Promise.all([
        rpc<Payment[]>("list_yatra_payments", { p_yatra_id: yatraId }),
        supabase
          .from("yatra_cards")
          .select("confirmed_count, total_seats, seats_remaining, package_price")
          .eq("id", yatraId)
          .maybeSingle(),
      ]);
      setRows(payments ?? []);
      if (yatra.data) {
        const row = yatra.data as {
          confirmed_count: number;
          total_seats: number;
          seats_remaining: number;
        };
        setSeats(
          `${row.confirmed_count} / ${row.total_seats} confirmed · ${row.seats_remaining} seats remaining`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payments.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [yatraId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    return rows.filter((row) => {
      if (filter === "all") return true;
      if (filter === "refund") return row.refund_requested;
      return row.status === filter;
    });
  }, [rows, filter]);

  const collected = rows
    .filter((row) => row.status === "successful")
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const refundCount = rows.filter((row) => row.refund_requested).length;

  function confirmRefund(payment: Payment) {
    Alert.alert(
      "Mark payment refunded?",
      `Confirm that ₹${Number(payment.amount).toLocaleString("en-IN")} for ${
        payment.full_name
      } has been refunded.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark refunded",
          onPress: () => void handleRefund(payment.id),
        },
      ],
    );
  }

  async function handleRefund(paymentId: string) {
    setBusyId(paymentId);
    setError(null);
    try {
      await rpc("mark_refunded", { p_payment_id: paymentId, p_partial: false });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark refunded.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleVerify(payment: Payment, nextStatus: "verified" | "unverified" | "rejected") {
    setBusyId(payment.id);
    setError(null);
    try {
      await rpc("verify_yatra_payment_submission", {
        p_payment_id: payment.id,
        p_verification_status: nextStatus,
        p_note: null,
      });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update payment verification.");
    } finally {
      setBusyId(null);
    }
  }

  async function viewProof(payment: Payment) {
    if (!payment.proof_path) return;
    setBusyId(payment.id);
    setError(null);
    try {
      const { data, error: signErr } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(payment.proof_path, 180);
      if (signErr || !data?.signedUrl) {
        throw new Error(signErr?.message || "Could not load payment proof screenshot.");
      }
      setProofPreviewTitle(
        `${payment.full_name} · ₹${Number(payment.amount).toLocaleString("en-IN")}`,
      );
      setProofPreviewUrl(data.signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payment proof.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
        >
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageTitle}>Payments & Proofs</Text>
              {seats ? <Text style={styles.pageSubtitle}>{seats}</Text> : null}
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{rows.length} records</Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.summaryBox}>
              <View style={styles.summaryIcon}>
                <IndianRupee size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
              </View>
              <Text style={styles.summaryLabel}>Collected</Text>
              <Text style={styles.summaryVal}>₹{collected.toLocaleString("en-IN")}</Text>
            </View>
            <View style={styles.summaryBox}>
              <View style={styles.summaryIcon}>
                <RotateCcw size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
              </View>
              <Text style={styles.summaryLabel}>Refunds pending</Text>
              <Text style={styles.summaryVal}>{refundCount}</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.chipRow}
          >
            {(
              [
                ["all", "All"],
                ["successful", "Successful"],
                ["pending", "Pending"],
                ["failed", "Failed"],
                ["refund", "Refunds"],
              ] as [PaymentFilter, string][]
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setFilter(key)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.quickActionRow}>
            <Pressable
              onPress={() =>
                router.push({ pathname: "/organiser/participants/[yatraId]", params: { yatraId } })
              }
              style={({ pressed }) => [styles.linkActionBtn, pressed && { opacity: 0.85 }]}
            >
              <Users size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <Text style={styles.linkActionText}>Participants & group chat</Text>
              <ArrowRight size={14} color={homeTheme.colors.PRIMARY_PURPLE} />
            </Pressable>

            <Pressable
              onPress={() =>
                void Share.share({
                  message: [
                    "date,name,amount,status,provider,receipt",
                    ...visible.map(
                      (row) =>
                        `${row.created_at},${row.full_name},${row.amount},${row.status},${
                          row.provider
                        },${row.receipt_number ?? ""}`,
                    ),
                  ].join("\n"),
                })
              }
              style={({ pressed }) => [styles.csvBtn, pressed && { opacity: 0.85 }]}
            >
              <Download size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <Text style={styles.linkActionText}>CSV</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {loading && rows.length === 0 ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading payments...</Text>
            </View>
          ) : visible.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <CreditCard size={22} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={1.8} />
              </View>
              <Text style={styles.stateTitle}>No payment records match</Text>
              <Text style={styles.stateSub}>
                Payments appear here when approved travellers complete QR checkout.
              </Text>
            </View>
          ) : (
            visible.map((row) => {
              const sTone = statusTone(row.status);
              const vLabel = row.verification_status === "verified" ? "Verified" : row.verification_status;
              const vTone = statusTone(row.verification_status);
              const isBusy = busyId === row.id;

              return (
                <View key={row.id} style={styles.paymentCard}>
                  <View style={styles.cardTop}>
                    <Text style={styles.nameText}>{row.full_name}</Text>
                    <View style={styles.pillsRow}>
                      <View style={[styles.badge, { backgroundColor: sTone.bg }]}>
                        <Text style={[styles.badgeText, { color: sTone.fg }]}>{row.status}</Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: vTone.bg }]}>
                        <Text style={[styles.badgeText, { color: vTone.fg }]}>{vLabel}</Text>
                      </View>
                    </View>
                  </View>

                  <Text style={styles.amountText}>
                    ₹{Number(row.amount).toLocaleString("en-IN")} · {row.provider.toUpperCase()}
                  </Text>

                  <Text style={styles.metaText}>
                    {row.receipt_number ? `Receipt ${row.receipt_number}` : "No receipt"} ·{" "}
                    {row.created_at.slice(0, 10)}
                    {row.transaction_reference ? ` · Ref ${row.transaction_reference}` : ""}
                    {row.refund_requested ? " · Refund requested" : ""}
                  </Text>

                  {row.verified_at ? (
                    <Text style={styles.metaText}>
                      Verified {row.verified_at.slice(0, 10)}
                      {row.verified_by_name ? ` by ${row.verified_by_name}` : ""}
                    </Text>
                  ) : null}

                  {row.proof_deleted_at ? (
                    <Text style={styles.metaText}>
                      Payment screenshot permanently deleted after 72h retention.
                    </Text>
                  ) : null}

                  {row.note ? <Text style={styles.noteText}>{row.note}</Text> : null}

                  <View style={styles.cardActions}>
                    {row.proof_path ? (
                      <Pressable
                        disabled={isBusy}
                        onPress={() => void viewProof(row)}
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          pressed && { opacity: 0.85 },
                          isBusy && { opacity: 0.6 },
                        ]}
                      >
                        <Eye size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                        <Text style={styles.secondaryBtnText}>View screenshot</Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      disabled={isBusy}
                      onPress={() =>
                        void toggleVerify(
                          row,
                          row.verification_status === "verified" ? "unverified" : "verified",
                        )
                      }
                      style={({ pressed }) => [
                        row.status === "pending" ? styles.primaryBtn : styles.secondaryBtn,
                        pressed && { opacity: 0.88 },
                        isBusy && { opacity: 0.6 },
                      ]}
                    >
                      <CheckCircle2
                        size={14}
                        color={
                          row.status === "pending"
                            ? homeTheme.colors.WHITE
                            : homeTheme.colors.PRIMARY_PURPLE
                        }
                        strokeWidth={2.2}
                      />
                      <Text
                        style={
                          row.status === "pending" ? styles.primaryBtnText : styles.secondaryBtnText
                        }
                      >
                        {row.status === "pending"
                          ? "Confirm payment"
                          : row.verification_status === "verified"
                            ? "Mark unverified"
                            : "Verify payment"}
                      </Text>
                    </Pressable>

                    {row.status === "pending" ? (
                      <Pressable
                        disabled={isBusy}
                        onPress={() => void toggleVerify(row, "rejected")}
                        style={({ pressed }) => [
                          styles.dangerBtn,
                          pressed && { opacity: 0.85 },
                          isBusy && { opacity: 0.6 },
                        ]}
                      >
                        <XCircle size={14} color="#B4233C" strokeWidth={2.2} />
                        <Text style={styles.dangerBtnText}>Reject</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {row.refund_requested ? (
                    <Pressable
                      disabled={isBusy}
                      onPress={() => confirmRefund(row)}
                      style={({ pressed }) => [
                        styles.secondaryBtnFull,
                        pressed && { opacity: 0.85 },
                        isBusy && { opacity: 0.6 },
                      ]}
                    >
                      <RotateCcw
                        size={14}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                        strokeWidth={2.2}
                      />
                      <Text style={styles.secondaryBtnText}>Mark refunded</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/yatras");
        }}
      />

      <Modal
        visible={Boolean(proofPreviewUrl)}
        animationType="fade"
        transparent
        onRequestClose={() => setProofPreviewUrl(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{proofPreviewTitle || "Payment proof"}</Text>
              <Pressable
                onPress={() => setProofPreviewUrl(null)}
                hitSlop={10}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={homeTheme.colors.DEEP_PURPLE} />
              </Pressable>
            </View>
            {proofPreviewUrl ? (
              <Image
                source={{ uri: proofPreviewUrl }}
                style={styles.proofImg}
                contentFit="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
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
  countPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  countPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 10,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 3,
  },
  summaryIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  summaryLabel: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  summaryVal: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 18,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  linkActionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  csvBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 13,
  },
  linkActionText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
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
  paymentCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  nameText: {
    flex: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  pillsRow: {
    flexDirection: "row",
    gap: 5,
    flexWrap: "wrap",
    justifyContent: "flex-end",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    textTransform: "capitalize",
  },
  amountText: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  metaText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  noteText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    minWidth: 115,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    flex: 1,
    minWidth: 115,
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
  secondaryBtnFull: {
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dangerBtn: {
    minWidth: 90,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: "#FFF1F3",
    borderWidth: 1,
    borderColor: "#F9CCD6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 11,
  },
  dangerBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: "#B4233C",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.72)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  modalTitle: {
    flex: 1,
    fontFamily: homeTheme.fonts.bold,
    fontSize: 14,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  proofImg: {
    width: "100%",
    height: 360,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
});
