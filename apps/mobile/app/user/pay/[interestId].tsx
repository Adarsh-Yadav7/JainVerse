import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ImagePlus,
  QrCode,
  Upload,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { StorageImage } from "@/src/components/StorageImage";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { PayDetailSkeleton } from "@/src/features/home/UserLoader";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Instructions = {
  yatra_id?: string;
  yatra_name: string;
  amount: number;
  upi_id: string | null;
  qr_path: string | null;
  status: string;
  confirmed_count: number;
  total_seats: number;
  seats_remaining: number;
  payment_id?: string | null;
  payment_status?: string | null;
  receipt_number?: string | null;
  proof_path?: string | null;
  transaction_reference?: string | null;
  verification_status?: string | null;
  verification_note?: string | null;
  booking_policy_accepted?: boolean;
  approval_copy?: string;
};

type PayResult = { result: string; receipt_number?: string; payment_id?: string };

export default function PayScreen() {
  const { interestId: rawInterestId } = useLocalSearchParams<{ interestId: string | string[] }>();
  const interestId = Array.isArray(rawInterestId) ? rawInterestId[0] : rawInterestId;
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [info, setInfo] = useState<Instructions | null>(null);
  const [result, setResult] = useState<PayResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [selectedProof, setSelectedProof] = useState<{
    uri: string;
    base64?: string | null;
    ext: "jpg" | "png" | "webp";
  } | null>(null);
  const [uploadedProofUrl, setUploadedProofUrl] = useState<string | null>(null);
  const [txReference, setTxReference] = useState("");
  const [idempotency] = useState(() => `qr-${interestId}-${Date.now()}`);

  const load = useCallback(async () => {
    if (!interestId) return;
    const data = await rpc<Instructions>("get_payment_instructions", { p_interest_id: interestId });
    const pendingOrPaid =
      data.payment_status === "pending" ||
      data.payment_status === "successful" ||
      data.status === "confirmed";
    if (data.status === "approved" && !pendingOrPaid && data.booking_policy_accepted === false) {
      router.replace({
        pathname: "/user/booking-review/[interestId]",
        params: { interestId },
      });
      return;
    }
    setInfo(data);

    if (data.transaction_reference && !txReference) {
      setTxReference(data.transaction_reference);
    }
    if (data.proof_path) {
      const { data: signed } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(data.proof_path, 300);
      if (signed?.signedUrl) setUploadedProofUrl(signed.signedUrl);
    } else {
      setUploadedProofUrl(null);
    }
  }, [interestId, txReference]);

  useEffect(() => {
    void load().catch((err: Error) => setError(err.message));
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function pickProofScreenshot() {
    setError(null);
    setFeedback(null);
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: false,
      selectionLimit: 1,
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return;
    const asset = picked.assets[0];
    const prepared = await prepareImageForUpload(asset, "proof");
    setSelectedProof({
      uri: prepared.uri,
      base64: prepared.base64,
      ext: prepared.ext,
    });
  }

  async function uploadAndAttachProof(proof: {
    uri: string;
    base64?: string | null;
    ext: "jpg" | "png" | "webp";
  }) {
    if (!profile?.userId || !interestId) {
      throw new Error("Sign in again to upload your payment screenshot.");
    }
    const storagePath = `${profile.userId}/${interestId}-${Date.now()}.${proof.ext}`;
    await uploadImage("payment-proofs", storagePath, proof.uri, {
      base64: proof.base64,
      skipCompression: true,
    });
    await rpc("submit_payment_proof", {
      p_interest_id: interestId,
      p_proof_path: storagePath,
      p_transaction_reference: txReference.trim() || null,
    });
    setSelectedProof(null);
  }

  async function confirmPaid() {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const response = await rpc<PayResult>("confirm_qr_payment", {
        p_interest_id: interestId,
        p_idempotency_key: idempotency,
      });
      setResult(response);
      if (selectedProof && (response.result === "pending_verification" || response.result === "confirmed")) {
        await uploadAndAttachProof(selectedProof);
        setFeedback("Payment screenshot submitted! Waiting for the organiser to verify your payment and add you to the group.");
      } else if (response.result === "pending_verification") {
        setFeedback("Payment marked as paid. Please upload your payment screenshot below so the organiser can verify it.");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function submitProofOnly() {
    if (!selectedProof) {
      setError("Please select a payment screenshot first.");
      return;
    }
    setUploadingProof(true);
    setError(null);
    setFeedback(null);
    try {
      await uploadAndAttachProof(selectedProof);
      setFeedback("Payment screenshot uploaded! Waiting for organiser verification.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload payment screenshot.");
    } finally {
      setUploadingProof(false);
    }
  }

  const isPendingVerification =
    info?.payment_status === "pending" || result?.result === "pending_verification";
  const isConfirmed = info?.status === "confirmed" || result?.result === "confirmed";
  const canPay =
    info?.status === "approved" &&
    !isPendingVerification &&
    (info.seats_remaining ?? 0) > 0;
  const receipt = result?.receipt_number ?? info?.receipt_number;
  const verificationStatus = info?.verification_status ?? "unverified";

  const statusLabel = isPendingVerification
    ? "Awaiting verification"
    : info?.status
      ? info.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : null;

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          style={s.scroll}
          contentContainerStyle={[
            s.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
          >
            <View style={s.titleRow}>
              <Text style={s.title}>Pay & Confirm Seat</Text>
              {statusLabel ? (
                <View style={s.statusPill}>
                  <Text style={s.statusPillText}>{statusLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text style={s.subtitle}>
              Complete UPI/QR payment and upload your payment screenshot for organiser verification.
            </Text>
          </LinearGradient>

          <View style={s.body}>
            {!info && !error ? <PayDetailSkeleton /> : null}

            {info ? (
              <View style={s.card}>
                <View style={s.cardTopRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.yatraTitle}>{info.yatra_name}</Text>
                    <Text style={s.seatsText}>
                      {info.confirmed_count}/{info.total_seats} confirmed · {info.seats_remaining} seats left
                    </Text>
                  </View>
                  <View style={s.amountBox}>
                    <Text style={s.amount}>₹{Number(info.amount).toLocaleString("en-IN")}</Text>
                  </View>
                </View>

                <View style={s.upiBox}>
                  <View style={s.upiHeaderRow}>
                    <QrCode size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.upiLabel}>Organiser UPI ID</Text>
                  </View>
                  <Text style={s.upiValue} selectable>
                    {info.upi_id || "The organiser has not added a UPI ID yet."}
                  </Text>
                </View>

                <StorageImage
                  bucket="yatra-media"
                  path={info.qr_path}
                  style={s.qrImage}
                  contentFit="contain"
                  fallback={
                    <View style={s.qrFallback}>
                      <Text style={s.mutedText}>
                        {info.qr_path
                          ? "Could not load the QR image. You can still pay using the UPI ID above."
                          : "No QR image has been uploaded yet. Pay using the UPI ID above."}
                      </Text>
                    </View>
                  }
                />
              </View>
            ) : null}

            {isPendingVerification && !isConfirmed ? (
              <View style={s.card}>
                <View style={s.confirmedHeader}>
                  <View style={s.inlineTitle}>
                    <Clock size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    <Text style={s.pendingTitle}>Waiting for Organiser</Text>
                  </View>
                  <View style={s.statusPill}>
                    <Text style={s.statusPillText}>
                      {info?.proof_path ? "Screenshot Uploaded" : "Upload Screenshot"}
                    </Text>
                  </View>
                </View>
                <Text style={s.mutedText}>
                  Your payment is waiting for the organiser to verify your screenshot and confirm your seat. Once confirmed, the organiser will add you to the Yatra group.
                </Text>
              </View>
            ) : null}

            {isConfirmed ? (
              <View style={[s.card, { borderColor: "#BBF7D0" }]}>
                <View style={s.confirmedHeader}>
                  <View style={s.inlineTitle}>
                    <CheckCircle2 size={17} strokeWidth={2} color={homeTheme.colors.SUCCESS} />
                    <Text style={s.confirmedTitle}>Seat Confirmed</Text>
                  </View>
                  <View style={[s.statusPill, { backgroundColor: "#ECFDF3" }]}>
                    <Text style={[s.statusPillText, { color: homeTheme.colors.SUCCESS }]}>
                      {verificationStatus === "verified" ? "Payment Verified" : verificationStatus.replace(/_/g, " ")}
                    </Text>
                  </View>
                </View>
                <Text style={s.mutedText}>
                  {receipt ? `Receipt: ${receipt}. ` : ""}
                  The organiser will add you to the Yatra group chat.
                </Text>
                {info?.verification_note ? (
                  <Text style={s.noteText}>Organiser note: {info.verification_note}</Text>
                ) : null}
              </View>
            ) : null}

            {(canPay || isPendingVerification || isConfirmed) && verificationStatus !== "verified" ? (
              <View style={s.card}>
                <View style={s.inlineTitle}>
                  <Upload size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.sectionTitle}>Upload Payment Screenshot (Proof)</Text>
                </View>
                <Text style={s.mutedText}>
                  After paying via UPI/QR, upload a screenshot of your payment so the organiser can verify it.
                </Text>

                {selectedProof ? (
                  <Image source={{ uri: selectedProof.uri }} style={s.proofPreview} contentFit="contain" />
                ) : uploadedProofUrl ? (
                  <View style={{ gap: 6 }}>
                    <Text style={s.submittedLabel}>Submitted screenshot:</Text>
                    <Image source={{ uri: uploadedProofUrl }} style={s.proofPreview} contentFit="contain" />
                  </View>
                ) : null}

                <TextInput
                  value={txReference}
                  onChangeText={setTxReference}
                  placeholder="UPI Transaction / UTR Reference (optional)"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  style={s.input}
                  editable={!busy && !uploadingProof}
                />

                <Pressable
                  onPress={() => void pickProofScreenshot()}
                  disabled={busy || uploadingProof}
                  style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.86 }]}
                >
                  <ImagePlus size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.secondaryBtnText}>
                    {selectedProof || uploadedProofUrl
                      ? "Choose different screenshot"
                      : "Select payment screenshot"}
                  </Text>
                </Pressable>

                {(isPendingVerification || isConfirmed) && selectedProof ? (
                  <Pressable
                    onPress={() => void submitProofOnly()}
                    disabled={uploadingProof}
                    style={({ pressed }) => [
                      s.primaryBtn,
                      uploadingProof && { opacity: 0.65 },
                      pressed && !uploadingProof && { opacity: 0.9 },
                    ]}
                  >
                    {uploadingProof ? (
                      <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                    ) : (
                      <Text style={s.primaryBtnText}>Submit Payment Screenshot</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {canPay ? (
              <Pressable
                onPress={() => void confirmPaid()}
                disabled={busy}
                style={({ pressed }) => [
                  s.primaryBtn,
                  busy && { opacity: 0.65 },
                  pressed && !busy && { opacity: 0.9 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.primaryBtnText}>
                    {selectedProof ? "I have paid & submit screenshot" : "I have paid"}
                  </Text>
                )}
              </Pressable>
            ) : null}

            {info?.status === "waitlisted" || result?.result === "waitlisted" ? (
              <View style={s.card}>
                <Text style={s.mutedText}>
                  This Yatra is full. You are waitlisted. The organiser must invite you if a seat opens.
                </Text>
              </View>
            ) : null}

            {feedback ? (
              <View style={s.feedbackBox}>
                <Text style={s.feedbackText}>{feedback}</Text>
              </View>
            ) : null}

            {error ? (
              <View style={s.errorBox}>
                <AlertCircle size={15} strokeWidth={2} color="#B42318" />
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scrollContent: { flexGrow: 1 },
  heroHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 5,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  statusPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  yatraTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  seatsText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  amountBox: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  amount: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 17,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  upiBox: {
    backgroundColor: "#FAF8FE",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5DDF5",
    gap: 4,
  },
  upiHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  upiLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  upiValue: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  qrImage: {
    height: 220,
    width: "100%",
    borderRadius: 12,
    backgroundColor: "#FAF8FE",
  },
  qrFallback: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FAF8FE",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  confirmedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  inlineTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  pendingTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  confirmedTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.SUCCESS,
  },
  noteText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  mutedText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  submittedLabel: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  proofPreview: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    backgroundColor: "#FAF8FE",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  input: {
    backgroundColor: "#FAF9FD",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  secondaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  feedbackBox: {
    backgroundColor: "#ECFDF3",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  feedbackText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: homeTheme.colors.SUCCESS,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FECDCA",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#B42318",
  },
});
