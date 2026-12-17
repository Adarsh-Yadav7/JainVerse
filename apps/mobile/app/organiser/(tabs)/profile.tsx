import {
  getSeedLegalDocument,
  ORGANISER_POLICY_LIST_KEYS,
  validateSelectedLocation,
  type SelectedLocation,
} from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Eye,
  FileText,
  Globe,
  LogOut,
  Phone,
  QrCode,
  ShieldCheck,
  Star,
  UserRound,
} from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatePlacePicker } from "@/src/components/StatePlacePicker";
import { StorageImage } from "@/src/components/StorageImage";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { getOrganiserBottomClearance } from "@/src/features/organiser/OrganiserBottomNavigation";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { openLegalDocumentScreen } from "@/src/features/legal/LegalComponents";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";
import { fetchSavedLocation, resolveLocationId } from "@/src/services/locations";
import { homeTheme } from "@/src/theme";

type OrganiserRecord = {
  id: string;
  organiser_name: string | null;
  business_name: string | null;
  description: string | null;
  logo_path: string | null;
  instagram_url: string | null;
  website_url: string | null;
  public_city_id: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  mobile: string | null;
  verification_status: string;
  account_status: string;
};

type SummaryYatra = { id: string; name: string; status: string; departure_date: string };

export default function OrganiserProfile() {
  const { profile, legalStatus, signOut } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [organiserId, setOrganiserId] = useState<string | null>(profile?.organiserId ?? null);
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [logoErrorReason, setLogoErrorReason] = useState<string | null>(null);
  const [instagramUrl, setInstagramUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [publicCityState, setPublicCityState] = useState<string | null>(null);
  const [publicCityPlace, setPublicCityPlace] = useState<SelectedLocation | null>(null);
  const [upiId, setUpiId] = useState("");
  const [upiQrPath, setUpiQrPath] = useState<string | null>(null);
  const [mobile, setMobile] = useState("");
  const [qrErrorReason, setQrErrorReason] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState("unverified");
  const [accountStatus, setAccountStatus] = useState("active");
  const [rating, setRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [completedYatras, setCompletedYatras] = useState<SummaryYatra[]>([]);
  const [publishedGalleries, setPublishedGalleries] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pickingMediaRef = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: null }).catch(() => undefined);
      const row = await rpc<OrganiserRecord | null>("get_my_organiser");
      if (row) {
        setOrganiserId(row.id);
        setName(row.organiser_name ?? "");
        setBusiness(row.business_name ?? "");
        setDescription(row.description ?? "");
        setLogo(row.logo_path ?? null);
        setLogoErrorReason(null);
        setInstagramUrl(row.instagram_url ?? "");
        setWebsiteUrl(row.website_url ?? "");
        const savedCity = await fetchSavedLocation("city", row.public_city_id);
        setPublicCityState(savedCity?.state ?? null);
        setPublicCityPlace(savedCity?.place ?? null);
        setUpiId(row.upi_id ?? "");
        setUpiQrPath(row.upi_qr_path ?? null);
        setMobile(row.mobile ?? "");
        setQrErrorReason(null);
        setVerificationStatus(row.verification_status ?? "unverified");
        setAccountStatus(row.account_status ?? "active");

        const [avg, count, completedRes, galleriesRes] = await Promise.all([
          rpc<number>("organiser_rating", { p_organiser_id: row.id }).catch(() => 0),
          rpc<number>("organiser_review_count", { p_organiser_id: row.id }).catch(() => 0),
          supabase
            .from("yatras")
            .select("id, name, status, departure_date")
            .eq("organiser_id", row.id)
            .eq("status", "completed")
            .order("departure_date", { ascending: false })
            .limit(5),
          supabase
            .from("organiser_yatra_galleries")
            .select("id", { count: "exact", head: true })
            .eq("organiser_id", row.id)
            .eq("status", "published"),
        ]);
        setRating(Number(avg ?? 0));
        setReviewCount(Number(count ?? 0));
        setCompletedYatras((completedRes.data ?? []) as SummaryYatra[]);
        setPublishedGalleries(galleriesRes.count ?? 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser profile.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (pickingMediaRef.current) return;
      void load();
    }, [load]),
  );

  async function persistMediaPatch(patch: { logoPath?: string | null; qrPath?: string | null }) {
    if (!name.trim()) return false;
    await rpc("upsert_my_organiser_profile", {
      p_organiser_name: name.trim(),
      p_description: description.trim(),
      p_logo_path: patch.logoPath ?? logo,
      p_business_name: business.trim(),
      p_upi_note: null,
      p_instagram_url: null,
      p_website_url: null,
      p_public_city_id: null,
      p_upi_id: null,
      p_upi_qr_path: patch.qrPath ?? upiQrPath,
      p_mobile: null,
    });
    return true;
  }

  async function pickLogo() {
    setError(null);
    setStatusMessage(null);
    pickingMediaRef.current = true;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      setBusy(true);
      const asset = picked.assets[0];
      const targetOrgId = organiserId ?? profile?.organiserId;
      const prepared = await prepareImageForUpload(asset, "logo");
      const path = targetOrgId
        ? `organisers/${targetOrgId}/${Date.now()}.${prepared.ext}`
        : `organisers/${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
      setLogo(path);
      setLogoErrorReason(null);
      const savedNow = await persistMediaPatch({ logoPath: path });
      setStatusMessage(
        savedNow
          ? "Logo uploaded and saved."
          : "Logo uploaded. Enter Display name and tap Save profile to apply.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload logo.");
    } finally {
      setBusy(false);
      pickingMediaRef.current = false;
    }
  }

  async function pickQr() {
    setError(null);
    setStatusMessage(null);
    pickingMediaRef.current = true;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      setBusy(true);
      const asset = picked.assets[0];
      const targetOrgId = organiserId ?? profile?.organiserId;
      const prepared = await prepareImageForUpload(asset, "qr");
      const path = targetOrgId
        ? `organisers/${targetOrgId}/qr-${Date.now()}.${prepared.ext}`
        : `organisers/qr-${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
      setUpiQrPath(path);
      setQrErrorReason(null);
      const savedNow = await persistMediaPatch({ qrPath: path });
      setStatusMessage(
        savedNow
          ? "Payment QR uploaded and saved."
          : "Payment QR uploaded. Enter Display name and tap Save profile to apply.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload payment QR.");
    } finally {
      setBusy(false);
      pickingMediaRef.current = false;
    }
  }

  async function save() {
    if (!name.trim()) {
      setError("Display name is required.");
      return;
    }
    const cityValidation = validateSelectedLocation({
      label: "Public city",
      selectedState: publicCityState,
      selectedPlace: publicCityPlace,
      required: false,
    });
    if (cityValidation) {
      setError(cityValidation);
      return;
    }
    const trimmedMobile = mobile.trim();
    if (trimmedMobile) {
      const digitsOnly = trimmedMobile.replace(/\D/g, "");
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        setError("Enter a valid contact number (7–15 digits) or leave it blank.");
        return;
      }
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const resolvedCityId = publicCityPlace
        ? await resolveLocationId("city", publicCityPlace)
        : null;
      await rpc("upsert_my_organiser_profile", {
        p_organiser_name: name.trim(),
        p_description: description.trim(),
        p_logo_path: logo,
        p_business_name: business.trim(),
        p_upi_note: null,
        p_instagram_url: instagramUrl.trim(),
        p_website_url: websiteUrl.trim(),
        p_public_city_id: resolvedCityId,
        p_upi_id: upiId.trim(),
        p_upi_qr_path: upiQrPath,
        p_mobile: trimmedMobile,
      });
      if (publicCityPlace && resolvedCityId) {
        setPublicCityPlace({ ...publicCityPlace, id: resolvedCityId });
      }
      setStatusMessage("Organiser profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getOrganiserBottomClearance(insets.bottom) + 22;

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.ScrollView
          style={s.scroll}
          contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={homeTheme.colors.PRIMARY_PURPLE}
              colors={[homeTheme.colors.PRIMARY_PURPLE]}
              progressViewOffset={navbarHeight}
            />
          }
        >
          {/* Lavender Top Header & Overview Card */}
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[s.headerWrap, { paddingTop: navbarHeight + 6 }]}
          >
            <Text style={s.title}>Organiser Profile</Text>
            <Text style={s.subtitle}>
              Manage your public Sangh details, verification & default UPI payment
            </Text>

            {loading ? (
              <View style={s.loadingCard}>
                <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.mutedText}>Loading profile…</Text>
              </View>
            ) : (
              <View style={s.heroCard}>
                <View style={s.logoRow}>
                  <Pressable
                    onPress={() => void pickLogo()}
                    disabled={busy}
                    style={({ pressed }) => [s.avatarWrap, pressed && { opacity: 0.9 }]}
                  >
                    <StorageImage
                      path={logo}
                      style={s.logo}
                      contentFit="cover"
                      onLoadFailed={(reason) =>
                        setLogoErrorReason(reason ?? "Could not load image")
                      }
                      fallback={
                        <View style={[s.logo, s.logoFallback]}>
                          <Text style={s.logoInitials}>
                            {(name || "JV").slice(0, 2).toUpperCase()}
                          </Text>
                        </View>
                      }
                    />
                    <View style={s.cameraBadge}>
                      <Camera size={12} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
                    </View>
                  </Pressable>

                  <View style={{ flex: 1, gap: 5 }}>
                    <Text style={s.orgDisplayName} numberOfLines={1}>
                      {name.trim() || "Organiser Name"}
                    </Text>

                    <View style={s.badgeRow}>
                      <View
                        style={[
                          s.badgePill,
                          verificationStatus === "verified" && s.badgePillSuccess,
                        ]}
                      >
                        {verificationStatus === "verified" ? (
                          <BadgeCheck
                            size={11}
                            strokeWidth={2.2}
                            color={homeTheme.colors.SUCCESS}
                          />
                        ) : null}
                        <Text
                          style={[
                            s.badgePillText,
                            verificationStatus === "verified" && s.badgePillTextSuccess,
                          ]}
                        >
                          {verificationStatus}
                        </Text>
                      </View>
                      <View style={s.badgePill}>
                        <Text style={s.badgePillText}>{accountStatus}</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {logoErrorReason ? (
                  <Text style={s.mutedText}>
                    Stored logo could not be loaded. Tap the logo to re-upload.
                  </Text>
                ) : null}

                {/* Metrics Strip */}
                <View style={s.metricsRow}>
                  <View style={s.metricBox}>
                    <View style={s.metricValRow}>
                      <Star
                        size={13}
                        strokeWidth={2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                        fill={reviewCount > 0 ? homeTheme.colors.PRIMARY_PURPLE : "transparent"}
                      />
                      <Text style={s.metricValue}>
                        {reviewCount > 0 ? rating.toFixed(1) : "New"}
                      </Text>
                    </View>
                    <Text style={s.metricLabel}>
                      {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
                    </Text>
                  </View>
                  <View style={s.metricDivider} />
                  <View style={s.metricBox}>
                    <Text style={s.metricValue}>{publishedGalleries}</Text>
                    <Text style={s.metricLabel}>Galleries</Text>
                  </View>
                </View>

                {profile?.organiserId ? (
                  <View style={s.heroBtnRow}>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/organiser/preview-profile",
                          params: { id: profile.organiserId! },
                        })
                      }
                      style={({ pressed }) => [s.heroActionBtn, pressed && { opacity: 0.8 }]}
                    >
                      <Eye size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      <Text style={s.heroActionText}>Preview public</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => router.push("/organiser/reviews")}
                      style={({ pressed }) => [s.heroActionBtn, pressed && { opacity: 0.8 }]}
                    >
                      <Star size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      <Text style={s.heroActionText}>View reviews</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            )}
          </LinearGradient>

          {!loading ? (
            <View style={s.bodyContainer}>
              {statusMessage ? (
                <View style={s.successBanner}>
                  <CheckCircle2 size={15} strokeWidth={2.2} color={homeTheme.colors.SUCCESS} />
                  <Text style={s.successText}>{statusMessage}</Text>
                </View>
              ) : null}

              {error ? (
                <View style={s.errorBanner}>
                  <AlertCircle size={15} strokeWidth={2.2} color="#B42318" />
                  <Text style={s.errorText}>{error}</Text>
                </View>
              ) : null}

              {/* Profile Details Card */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <UserRound size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Organiser Details</Text>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Display Name *</Text>
                  <View style={s.inputWrap}>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder="Organiser display name"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Business / Sangh Name</Text>
                  <View style={s.inputWrap}>
                    <Building2 size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <TextInput
                      value={business}
                      onChangeText={setBusiness}
                      placeholder="Sangh, trust, or group name"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Contact Number (optional)</Text>
                  <View style={s.inputWrap}>
                    <Phone size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <TextInput
                      value={mobile}
                      onChangeText={setMobile}
                      placeholder="Optional contact number (no OTP required)"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      keyboardType="phone-pad"
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Description</Text>
                  <View style={s.textAreaWrap}>
                    <TextInput
                      value={description}
                      onChangeText={setDescription}
                      placeholder="Tell travellers about your Yatras and experience..."
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      multiline
                      style={s.textArea}
                    />
                  </View>
                </View>

                <StatePlacePicker
                  label="Public city"
                  kind="city"
                  selectedState={publicCityState}
                  selectedPlace={publicCityPlace}
                  onChangeState={setPublicCityState}
                  onChangePlace={setPublicCityPlace}
                  placePlaceholder="Type your city or town..."
                  allowClear
                />
              </View>

              {/* Social Links Card */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <Globe size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Social & Website</Text>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Instagram URL</Text>
                  <View style={s.inputWrap}>
                    <TextInput
                      value={instagramUrl}
                      onChangeText={setInstagramUrl}
                      placeholder="https://instagram.com/..."
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      autoCapitalize="none"
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>Website URL</Text>
                  <View style={s.inputWrap}>
                    <TextInput
                      value={websiteUrl}
                      onChangeText={setWebsiteUrl}
                      placeholder="https://..."
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      autoCapitalize="none"
                      style={s.input}
                    />
                  </View>
                </View>
              </View>

              {/* UPI & Payment QR Card */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <QrCode size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Default Payment Details</Text>
                </View>

                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>
                    Default UPI ID (used across Yatras unless overridden)
                  </Text>
                  <View style={s.inputWrap}>
                    <TextInput
                      value={upiId}
                      onChangeText={setUpiId}
                      placeholder="sangh@upi"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      autoCapitalize="none"
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={s.qrPreviewWrap}>
                  <StorageImage
                    path={upiQrPath}
                    style={s.qrImage}
                    contentFit="contain"
                    onLoadFailed={(reason) => setQrErrorReason(reason ?? "Could not load image")}
                    fallback={
                      <View style={s.qrPlaceholder}>
                        <QrCode size={24} strokeWidth={1.8} color={homeTheme.colors.PRIMARY_PURPLE} />
                        <Text style={s.mutedText}>
                          {upiQrPath && qrErrorReason
                            ? "Stored payment QR could not be loaded. Tap below to re-upload."
                            : "No default payment QR uploaded yet."}
                        </Text>
                      </View>
                    }
                  />
                </View>

                <Pressable
                  onPress={() => void pickQr()}
                  disabled={busy}
                  style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.85 }]}
                >
                  <Text style={s.secondaryBtnText}>
                    {upiQrPath ? "Replace Default Payment QR" : "Upload Default Payment QR"}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => void save()}
                disabled={busy}
                style={({ pressed }) => [
                  s.saveBtn,
                  busy && { opacity: 0.65 },
                  pressed && !busy && { opacity: 0.9 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.saveBtnText}>Save Profile</Text>
                )}
              </Pressable>

              {/* Completed Yatras Galleries */}
              {completedYatras.length > 0 ? (
                <View style={s.card}>
                  <Text style={s.cardTitle}>Completed Yatras & Photo Galleries</Text>
                  {completedYatras.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        router.push({
                          pathname: "/organiser/gallery/[yatraId]",
                          params: { yatraId: item.id },
                        })
                      }
                      style={({ pressed }) => [s.yatraLinkRow, pressed && { opacity: 0.8 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={s.yatraLinkName}>{item.name}</Text>
                        <Text style={s.mutedText}>{item.departure_date}</Text>
                      </View>
                      <Text style={s.yatraLinkAction}>Photos</Text>
                      <ChevronRight
                        size={14}
                        strokeWidth={2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {/* Legal & Policies */}
              <View style={s.card}>
                <View style={s.cardTitleRow}>
                  <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <Text style={s.cardTitle}>Legal & Policies</Text>
                </View>

                {ORGANISER_POLICY_LIST_KEYS.map((docKey) => {
                  const live = legalStatus?.documents.find((d) => d.document_key === docKey);
                  const meta = live ?? getSeedLegalDocument(docKey);
                  const sub =
                    docKey === "food_dietary_policy"
                      ? `v${meta.version} · Confirmed per Yatra`
                      : live?.accepted_version
                        ? `Accepted v${live.accepted_version}`
                        : `v${meta.version}`;
                  return (
                    <Pressable
                      key={docKey}
                      onPress={() => openLegalDocumentScreen(docKey)}
                      style={({ pressed }) => [s.yatraLinkRow, pressed && { opacity: 0.8 }]}
                    >
                      <FileText size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.yatraLinkName}>{meta.title}</Text>
                        <Text style={s.mutedText}>{sub}</Text>
                      </View>
                      <ChevronRight
                        size={14}
                        strokeWidth={2}
                        color={homeTheme.colors.SECONDARY_TEXT}
                      />
                    </Pressable>
                  );
                })}

                <Pressable
                  onPress={() => router.push("/organiser/legal-policies")}
                  style={({ pressed }) => [s.yatraLinkRow, pressed && { opacity: 0.8 }]}
                >
                  <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.yatraLinkName}>Open All Legal & Policies</Text>
                  </View>
                  <ChevronRight
                    size={14}
                    strokeWidth={2}
                    color={homeTheme.colors.PRIMARY_PURPLE}
                  />
                </Pressable>
              </View>

              {/* Log Out */}
              <Pressable
                onPress={() => void signOut().then(() => router.replace("/login"))}
                style={({ pressed }) => [s.logoutBtn, pressed && { opacity: 0.88 }]}
              >
                <LogOut size={16} strokeWidth={2} color="#B42318" />
                <Text style={s.logoutBtnText}>Log Out</Text>
              </Pressable>
            </View>
          ) : null}
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <OrganiserNavbar backdropOpacity={backdropOpacity} />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scrollContent: {
    flexGrow: 1,
  },

  headerWrap: {
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
    marginBottom: 12,
  },
  loadingCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },

  heroCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 15,
    gap: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  avatarWrap: {
    position: "relative",
  },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  logoFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoInitials: {
    fontSize: 19,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderWidth: 2,
    borderColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  orgDisplayName: {
    fontSize: 16,
    lineHeight: 21,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgePillSuccess: {
    backgroundColor: "#ECFDF3",
  },
  badgePillText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
    textTransform: "capitalize",
  },
  badgePillTextSuccess: {
    color: homeTheme.colors.SUCCESS,
  },

  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
    paddingVertical: 9,
  },
  metricBox: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  metricValRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metricValue: {
    fontSize: 14.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  metricLabel: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: homeTheme.colors.BORDER,
  },

  heroBtnRow: {
    flexDirection: "row",
    gap: 8,
  },
  heroActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  heroActionText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 14,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    gap: 11,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  cardTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  mutedText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },

  fieldBlock: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  inputWrap: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 11,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 8,
  },
  textAreaWrap: {
    minHeight: 84,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  textArea: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlignVertical: "top",
    minHeight: 68,
  },

  qrPreviewWrap: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  qrImage: {
    width: "100%",
    height: 170,
  },
  qrPlaceholder: {
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },

  secondaryBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  saveBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  yatraLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },
  yatraLinkName: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  yatraLinkAction: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  logoutBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: "#FECDCA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutBtnText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: "#B42318",
  },

  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF3",
    borderWidth: 1,
    borderColor: "#A6F4C5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SUCCESS,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
});
