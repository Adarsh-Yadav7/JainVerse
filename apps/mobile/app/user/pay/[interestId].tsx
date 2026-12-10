import { APPROVAL_COPY } from "@jain-yatra/shared";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StorageImage } from "@/src/components/StorageImage";
import { Button, Card, ErrorText, Muted, Pill, Screen, Title } from "@/src/components/ui";
import { PayDetailSkeleton } from "@/src/features/home/UserLoader";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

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
};

type PayResult = { result: string; receipt_number?: string; payment_id?: string };

export default function PayScreen() {
  const { interestId: rawInterestId } = useLocalSearchParams<{ interestId: string | string[] }>();
  const interestId = Array.isArray(rawInterestId) ? rawInterestId[0] : rawInterestId;
  const { profile } = useSession();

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

  return (
    <Screen>
      <View style={s.titleRow}>
        <Title>Pay & Confirm Seat</Title>
        {info?.status ? <Pill label={isPendingVerification ? "awaiting verification" : info.status} /> : null}
      </View>
      <Muted>{APPROVAL_COPY}</Muted>

      {!info && !error ? <PayDetailSkeleton /> : null}

      {info ? (
        <Card>
          <Text style={s.yatraTitle}>{info.yatra_name}</Text>
          <Text style={s.amount}>₹{Number(info.amount).toLocaleString("en-IN")}</Text>
          <Muted>
            {info.confirmed_count}/{info.total_seats} confirmed · {info.seats_remaining} seats left
          </Muted>

          <View style={s.upiBox}>
            <Text style={s.upiLabel}>Organiser UPI ID</Text>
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
              <Muted>
                {info.qr_path
                  ? "Could not load the QR image. You can still pay using the UPI ID above."
                  : "No QR image has been uploaded yet. Pay using the UPI ID above."}
              </Muted>
            }
          />
        </Card>
      ) : null}

      {isPendingVerification && !isConfirmed ? (
        <Card>
          <View style={s.confirmedHeader}>
            <Text style={s.pendingTitle}>Waiting for Organiser</Text>
            <Pill label={info?.proof_path ? "Screenshot Uploaded" : "Upload Screenshot"} />
          </View>
          <Muted>
            Your payment is waiting for the organiser to verify your screenshot and confirm your seat. Once confirmed, the organiser will add you to the Yatra group.
          </Muted>
        </Card>
      ) : null}

      {isConfirmed ? (
        <Card>
          <View style={s.confirmedHeader}>
            <Text style={s.confirmedTitle}>Seat Confirmed</Text>
            <Pill label={verificationStatus === "verified" ? "Payment Verified" : verificationStatus} />
          </View>
          <Muted>
            {receipt ? `Receipt: ${receipt}. ` : ""}
            The organiser will add you to the Yatra group chat.
          </Muted>
          {info?.verification_note ? (
            <Text style={s.noteText}>Organiser note: {info.verification_note}</Text>
          ) : null}
        </Card>
      ) : null}

      {(canPay || isPendingVerification || isConfirmed) && verificationStatus !== "verified" ? (
        <Card>
          <Text style={s.sectionTitle}>Upload Payment Screenshot (Proof)</Text>
          <Muted>
            After paying via UPI/QR, upload a screenshot of your payment so the organiser can verify it.
          </Muted>

          {selectedProof ? (
            <Image source={{ uri: selectedProof.uri }} style={s.proofPreview} contentFit="contain" />
          ) : uploadedProofUrl ? (
            <View style={{ gap: 6 }}>
              <Muted>Submitted screenshot:</Muted>
              <Image source={{ uri: uploadedProofUrl }} style={s.proofPreview} contentFit="contain" />
            </View>
          ) : null}

          <TextInput
            value={txReference}
            onChangeText={setTxReference}
            placeholder="UPI Transaction / UTR Reference (optional)"
            placeholderTextColor={colors.muted}
            style={s.input}
            editable={!busy && !uploadingProof}
          />

          <Button
            label={selectedProof || uploadedProofUrl ? "Choose different screenshot" : "Select payment screenshot"}
            tone="ghost"
            onPress={() => void pickProofScreenshot()}
            busy={false}
          />

          {(isPendingVerification || isConfirmed) && selectedProof ? (
            <Button
              label="Submit Payment Screenshot"
              busy={uploadingProof}
              onPress={() => void submitProofOnly()}
            />
          ) : null}
        </Card>
      ) : null}

      {canPay ? (
        <Button
          label={selectedProof ? "I have paid & submit screenshot" : "I have paid"}
          busy={busy}
          onPress={() => void confirmPaid()}
        />
      ) : null}

      {info?.status === "waitlisted" || result?.result === "waitlisted" ? (
        <Card>
          <Muted>
            This Yatra is full. You are waitlisted. The organiser must invite you if a seat opens.
          </Muted>
        </Card>
      ) : null}

      {feedback ? (
        <View style={s.feedbackBox}>
          <Text style={s.feedbackText}>{feedback}</Text>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const s = StyleSheet.create({
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" },
  yatraTitle: { fontSize: 17, fontWeight: "800", color: colors.ink },
  amount: { fontSize: 24, fontWeight: "800", color: colors.purpleDark },
  upiBox: {
    backgroundColor: colors.bgSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 3,
  },
  upiLabel: { fontSize: 11.5, fontWeight: "700", color: colors.muted },
  upiValue: { fontSize: 15, fontWeight: "700", color: colors.ink },
  qrImage: {
    height: 220,
    width: "100%",
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
  },
  confirmedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  pendingTitle: { fontSize: 16, fontWeight: "800", color: colors.purpleDark },
  confirmedTitle: { fontSize: 16, fontWeight: "800", color: colors.success },
  noteText: { fontSize: 13, fontWeight: "600", color: colors.purpleDark },
  sectionTitle: { fontSize: 15.5, fontWeight: "800", color: colors.ink },
  proofPreview: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
  },
  feedbackBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BBE5CA",
  },
  feedbackText: { fontSize: 13, fontWeight: "600", color: colors.success },
});
