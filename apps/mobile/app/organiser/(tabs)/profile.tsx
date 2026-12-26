import {
  getSeedLegalDocument,
  ORGANISER_POLICY_LIST_KEYS,
  type SelectedLocation,
} from "@jain-yatra/shared";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Images,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
} from "lucide-react-native";
import { type ReactNode, useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Rect } from "react-native-svg";
import { DeleteAccountModal } from "@/src/components/DeleteAccountModal";
import { StorageImage } from "@/src/components/StorageImage";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { openLegalDocumentScreen } from "@/src/features/legal/LegalComponents";
import { getOrganiserBottomClearance } from "@/src/features/organiser/OrganiserBottomNavigation";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import {
  formatInstagramDisplay,
  formatWebsiteDisplay,
  normalizeExternalUrl,
} from "@/src/features/organiser/socialLinkHelpers";
import { supabase } from "@/src/lib/supabase";
import { invoke, prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";
import { fetchSavedLocation } from "@/src/services/locations";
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
  email: string | null;
  verification_status: string;
  account_status: string;
};

type SummaryYatra = { id: string; name: string; status: string; departure_date: string };

function InstagramOutlineIcon({ size = 17, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="2" y="2" width="20" height="20" rx="5" ry="5" stroke={color} strokeWidth={1.9} />
      <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={1.9} />
      <Circle cx="17.5" cy="6.5" r="1.1" fill={color} />
    </Svg>
  );
}

function InfoRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[s.infoRow, isLast && s.infoRowLast]}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
}

/**
 * Collapsible accordion card matching Traveller Profile's Personal Information dropdown
 * for smooth height/opacity transitions across Organiser sections.
 */
function CollapsibleSectionCard({
  icon,
  title,
  subtitle,
  accessibilityLabel,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);
  const chevronAnim = useRef(new Animated.Value(0)).current;
  const expandAnim = useRef(new Animated.Value(0)).current;

  const toggle = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      const toValue = next ? 1 : 0;
      Animated.parallel([
        Animated.timing(chevronAnim, {
          toValue,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(expandAnim, {
          toValue,
          duration: 260,
          easing: Easing.bezier(0.25, 0.1, 0.25, 1),
          useNativeDriver: false,
        }),
      ]).start();
      return next;
    });
  }, [chevronAnim, expandAnim]);

  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  const animatedHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(contentHeight, 1)],
  });

  const bodyOpacity = expandAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.4, 1],
  });

  return (
    <View style={[s.card, s.accordionCard]}>
      <Pressable
        onPress={toggle}
        style={s.cardHeaderRow}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        <View style={s.cardHeaderLeft}>
          <View style={s.cardIconBadge}>{icon}</View>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>{title}</Text>
            <Text style={s.cardSub} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>

        <View style={s.headerMiniIconBtn}>
          <Animated.View style={{ transform: [{ rotate: chevronRotate }] }}>
            <ChevronDown
              size={16}
              strokeWidth={2.2}
              color={homeTheme.colors.PRIMARY_PURPLE}
            />
          </Animated.View>
        </View>
      </Pressable>

      <Animated.View
        pointerEvents={open ? "auto" : "none"}
        style={[s.accordionClip, { height: animatedHeight, opacity: bodyOpacity }]}
      >
        <View
          style={s.infoMeasuredWrap}
          onLayout={(e) => {
            const h = Math.ceil(e.nativeEvent.layout.height);
            if (h > 0 && Math.abs(h - contentHeight) > 1) {
              setContentHeight(h);
            }
          }}
        >
          <View style={s.infoDivider} />
          {children}
        </View>
      </Animated.View>
    </View>
  );
}

function SocialExternalLinkRow({
  icon,
  label,
  displayText,
  onPress,
  isLast = false,
}: {
  icon: ReactNode;
  label: string;
  displayText: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.socialLinkRow,
        isLast && s.socialLinkRowLast,
        pressed && { opacity: 0.78 },
      ]}
      accessibilityRole="link"
      accessibilityLabel={`Open ${label}: ${displayText}`}
    >
      <View style={s.socialIconBox}>{icon}</View>
      <View style={s.socialTextCol}>
        <Text style={s.socialLabel}>{label}</Text>
        <Text style={s.socialValue} numberOfLines={1}>
          {displayText}
        </Text>
      </View>
      <ExternalLink size={15} strokeWidth={1.9} color={homeTheme.colors.SECONDARY_TEXT} />
    </Pressable>
  );
}

export default function OrganiserProfile() {
  const { profile, session, legalStatus, signOut } = useSession();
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
  const [publicCityPlace, setPublicCityPlace] = useState<SelectedLocation | null>(null);
  const [upiId, setUpiId] = useState("");
  const [upiQrPath, setUpiQrPath] = useState<string | null>(null);
  const [mobile, setMobile] = useState("");
  const [organiserEmail, setOrganiserEmail] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("unverified");
  const [accountStatus, setAccountStatus] = useState("active");
  const [rating, setRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [completedYatras, setCompletedYatras] = useState<SummaryYatra[]>([]);
  const [publishedGalleries, setPublishedGalleries] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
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
        setPublicCityPlace(savedCity?.place ?? null);
        setUpiId(row.upi_id ?? "");
        setUpiQrPath(row.upi_qr_path ?? null);
        setMobile(row.mobile ?? "");
        setOrganiserEmail(row.email ?? "");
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
      if (!name.trim()) {
        router.push("/organiser/edit-profile");
        return;
      }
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
      await rpc("upsert_my_organiser_profile", {
        p_organiser_name: name.trim(),
        p_description: description.trim(),
        p_logo_path: path,
        p_business_name: business.trim(),
        p_upi_note: null,
        p_instagram_url: null,
        p_website_url: null,
        p_public_city_id: null,
        p_upi_id: null,
        p_upi_qr_path: upiQrPath,
        p_mobile: null,
      });
      setStatusMessage("Logo updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload logo.");
    } finally {
      setBusy(false);
      pickingMediaRef.current = false;
    }
  }

  const organiserEmailClean = organiserEmail.trim().toLowerCase();
  const authEmailClean = (session?.user?.email ?? "").trim().toLowerCase();
  const registeredEmail =
    organiserEmailClean && (!authEmailClean || organiserEmailClean === authEmailClean)
      ? organiserEmailClean
      : "";
  const emailMismatch = Boolean(
    organiserEmailClean && authEmailClean && organiserEmailClean !== authEmailClean,
  );

  async function sendPasswordUpdateLink() {
    if (resetBusy) return;
    setPasswordModalError(null);
    setStatusMessage(null);
    setError(null);
    if (emailMismatch) {
      setPasswordModalError(
        "Your registered organiser email does not match your login email. Please contact admin.",
      );
      return;
    }
    if (!registeredEmail) {
      setPasswordModalError("No registered organiser email address was found for this account.");
      return;
    }
    setResetBusy(true);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("Request timed out. Please check your connection and try again.")),
          15000,
        );
      });
      const result = await Promise.race([
        invoke<{ email: string; sent: boolean }>("set-password", {
          action: "request_self",
        }),
        timeoutPromise,
      ]);
      setPasswordModalOpen(false);
      setStatusMessage(
        `Password setup link sent to ${result.email || registeredEmail}. Open the link from your email to set a new password.`,
      );
    } catch (err) {
      setPasswordModalError(
        err instanceof Error ? err.message : "Could not send password setup link.",
      );
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setResetBusy(false);
    }
  }

  const cityDisplay = publicCityPlace
    ? [publicCityPlace.name, publicCityPlace.state].filter(Boolean).join(", ")
    : "";

  const cleanInstagram = instagramUrl.trim();
  const cleanWebsite = websiteUrl.trim();
  const hasInstagram = Boolean(cleanInstagram);
  const hasWebsite = Boolean(cleanWebsite);

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getOrganiserBottomClearance(insets.bottom) + 22;

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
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
            Manage your public organiser details, verification & default UPI payment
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

                <View style={s.identityCol}>
                  <Text style={s.orgDisplayName} numberOfLines={1}>
                    {name.trim() || "Organiser Name"}
                  </Text>

                  {cityDisplay ? (
                    <View style={s.cityInline}>
                      <MapPin size={12} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                      <Text style={s.cityInlineText} numberOfLines={1}>
                        {cityDisplay}
                      </Text>
                    </View>
                  ) : null}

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

                <Pressable
                  style={({ pressed }) => [s.heroEditBtn, pressed && { opacity: 0.8 }]}
                  onPress={() => router.push("/organiser/edit-profile")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Edit organiser profile"
                >
                  <Pencil size={14} strokeWidth={2.1} color={homeTheme.colors.PRIMARY_PURPLE} />
                </Pressable>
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

            {/* 1. Organiser Information Dropdown */}
            <CollapsibleSectionCard
              icon={<UserRound size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />}
              title="Organiser Information"
              subtitle={
                mobile.trim() ||
                business.trim() ||
                cityDisplay ||
                "View organiser & payment details"
              }
              accessibilityLabel="Toggle organiser information"
            >
              <View style={s.infoGrid}>
                <InfoRow label="Display Name" value={name.trim() || "Not set"} />
                <InfoRow label="Business Name" value={business.trim() || "Not set"} />
                <InfoRow label="Registered Email" value={registeredEmail || "Not set"} />
                <InfoRow label="Contact Number" value={mobile.trim() || "Not added"} />
                <InfoRow label="Public City" value={cityDisplay || "Not set"} />
                <InfoRow label="Description" value={description.trim() || "Not added"} />
                <InfoRow label="Default UPI ID" value={upiId.trim() || "Not set"} />
                <InfoRow
                  label="Payment QR"
                  value={upiQrPath ? "Uploaded" : "Not uploaded"}
                  isLast={!hasInstagram && !hasWebsite}
                />
              </View>

              {hasInstagram || hasWebsite ? (
                <View style={s.socialLinksCard}>
                  {hasInstagram ? (
                    <SocialExternalLinkRow
                      icon={
                        <InstagramOutlineIcon size={17} color={homeTheme.colors.PRIMARY_PURPLE} />
                      }
                      label="Instagram"
                      displayText={formatInstagramDisplay(cleanInstagram)}
                      onPress={() => void Linking.openURL(normalizeExternalUrl(cleanInstagram))}
                      isLast={!hasWebsite}
                    />
                  ) : null}
                  {hasWebsite ? (
                    <SocialExternalLinkRow
                      icon={
                        <Globe size={17} strokeWidth={1.9} color={homeTheme.colors.PRIMARY_PURPLE} />
                      }
                      label="Website"
                      displayText={formatWebsiteDisplay(cleanWebsite)}
                      onPress={() => void Linking.openURL(normalizeExternalUrl(cleanWebsite))}
                      isLast
                    />
                  ) : null}
                </View>
              ) : null}

              <Pressable
                onPress={() => router.push("/organiser/edit-profile")}
                style={({ pressed }) => [s.dropdownEditLink, pressed && { opacity: 0.78 }]}
              >
                <Pencil size={13} strokeWidth={2.1} color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.dropdownEditLinkText}>Edit organiser details</Text>
              </Pressable>
            </CollapsibleSectionCard>

            {/* 2. Completed Trips & Photo Galleries Dropdown */}
            {completedYatras.length > 0 ? (
              <CollapsibleSectionCard
                icon={<Images size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />}
                title="Completed Trips & Photo Galleries"
                subtitle={`${completedYatras.length} completed ${completedYatras.length === 1 ? "trip" : "trips"}`}
                accessibilityLabel="Toggle completed trips and photo galleries"
              >
                <View style={s.dropdownListWrap}>
                  {completedYatras.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        router.push({
                          pathname: "/organiser/gallery/[yatraId]",
                          params: { yatraId: item.id },
                        })
                      }
                      style={({ pressed }) => [
                        s.yatraLinkRow,
                        idx === 0 && s.yatraLinkRowFirst,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={s.yatraLinkName}>{item.name}</Text>
                        <Text style={s.mutedTextLeft}>{item.departure_date}</Text>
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
              </CollapsibleSectionCard>
            ) : null}

            {/* 3. Legal & Policies Dropdown */}
            <CollapsibleSectionCard
              icon={
                <ShieldCheck size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              }
              title="Legal & Policies"
              subtitle="Terms, privacy & organiser agreements"
              accessibilityLabel="Toggle legal and policies"
            >
              <View style={s.dropdownListWrap}>
                {ORGANISER_POLICY_LIST_KEYS.map((docKey, idx) => {
                  const live = legalStatus?.documents.find((d) => d.document_key === docKey);
                  const meta = live ?? getSeedLegalDocument(docKey);
                  const sub =
                    docKey === "food_dietary_policy"
                      ? `v${meta.version} · Confirmed per Trip`
                      : live?.accepted_version
                        ? `Accepted v${live.accepted_version}`
                        : `v${meta.version}`;
                  return (
                    <Pressable
                      key={docKey}
                      onPress={() => openLegalDocumentScreen(docKey)}
                      style={({ pressed }) => [
                        s.yatraLinkRow,
                        idx === 0 && s.yatraLinkRowFirst,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <FileText size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.yatraLinkName}>{meta.title}</Text>
                        <Text style={s.mutedTextLeft}>{sub}</Text>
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
            </CollapsibleSectionCard>

            {/* Update Password */}
            <Pressable
              onPress={() => {
                setPasswordModalError(null);
                setPasswordModalOpen(true);
              }}
              style={({ pressed }) => [s.securityCard, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel="Update Password"
            >
              <View style={s.cardIconBadge}>
                <KeyRound size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.cardTitle}>Update Password</Text>
                <Text style={s.cardSub} numberOfLines={1}>
                  {registeredEmail
                    ? `Send setup link to ${registeredEmail}`
                    : "Send a setup link to your registered email"}
                </Text>
              </View>
              <ChevronRight
                size={16}
                strokeWidth={2}
                color={homeTheme.colors.PRIMARY_PURPLE}
              />
            </Pressable>

            {/* Log Out */}
            <Pressable
              onPress={() => void signOut().then(() => router.replace("/login"))}
              style={({ pressed }) => [s.logoutBtn, pressed && { opacity: 0.88 }]}
            >
              <LogOut size={16} strokeWidth={2} color="#B42318" />
              <Text style={s.logoutBtnText}>Log Out</Text>
            </Pressable>

            {/* Delete Account */}
            <Pressable
              onPress={() => setDeleteModalOpen(true)}
              style={({ pressed }) => [s.deleteAccountBtn, pressed && { opacity: 0.78 }]}
            >
              <Trash2 size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              <Text style={s.deleteAccountBtnText}>Delete Account</Text>
            </Pressable>
          </View>
        ) : null}
      </Animated.ScrollView>

      <OrganiserNavbar backdropOpacity={backdropOpacity} />

      <Modal
        visible={passwordModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!resetBusy) setPasswordModalOpen(false);
        }}
      >
        <Pressable
          style={s.modalBackdrop}
          onPress={() => {
            if (!resetBusy) setPasswordModalOpen(false);
          }}
        >
          <Pressable style={s.modalCard} onPress={() => undefined}>
            <View style={s.modalIconRow}>
              <View style={s.cardIconBadge}>
                <Mail size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.modalTitle}>Update Password</Text>
            </View>
            <Text style={s.modalBody}>
              We&apos;ll send a password setup link to your registered organiser email address. Open
              that link to set your new password.
            </Text>
            <View style={s.modalEmailPill}>
              <Text style={s.modalEmailText} numberOfLines={1}>
                {emailMismatch
                  ? "Email mismatch — contact admin"
                  : registeredEmail || "No registered email found"}
              </Text>
            </View>
            {passwordModalError ? (
              <View style={s.errorBanner}>
                <AlertCircle size={15} strokeWidth={2.2} color="#B42318" />
                <Text style={s.errorText}>{passwordModalError}</Text>
              </View>
            ) : null}
            <View style={s.modalActionRow}>
              <Pressable
                onPress={() => setPasswordModalOpen(false)}
                disabled={resetBusy}
                style={({ pressed }) => [
                  s.modalCancelBtn,
                  resetBusy && { opacity: 0.6 },
                  pressed && !resetBusy && { opacity: 0.8 },
                ]}
              >
                <Text style={s.modalCancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void sendPasswordUpdateLink()}
                disabled={resetBusy || !registeredEmail}
                style={({ pressed }) => [
                  s.modalPrimaryBtn,
                  (resetBusy || !registeredEmail) && { opacity: 0.6 },
                  pressed && !resetBusy && registeredEmail && { opacity: 0.9 },
                ]}
              >
                {resetBusy ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.modalPrimaryBtnText}>Send setup link</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <DeleteAccountModal
        visible={deleteModalOpen}
        roleLabel="Organiser"
        onClose={() => setDeleteModalOpen(false)}
        onDeleted={async () => {
          setDeleteModalOpen(false);
          await signOut();
          router.replace("/login");
        }}
      />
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
    gap: 12,
  },
  avatarWrap: {
    position: "relative",
  },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 30,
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
  identityCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  orgDisplayName: {
    fontSize: 16.5,
    lineHeight: 21,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  cityInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    flexShrink: 1,
  },
  cityInlineText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    flexShrink: 1,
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
  heroEditBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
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
  accordionCard: {
    gap: 0,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  cardIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cardSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 1,
  },
  headerMiniIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  accordionClip: {
    overflow: "hidden",
  },
  infoMeasuredWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  infoDivider: {
    marginTop: 10,
    marginBottom: 4,
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
  },
  infoGrid: {
    gap: 2,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  infoValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  socialLinksCard: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    overflow: "hidden",
  },
  socialLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeTheme.colors.BORDER,
  },
  socialLinkRowLast: {
    borderBottomWidth: 0,
  },
  socialIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  socialTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  socialLabel: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  socialValue: {
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
    textDecorationLine: "underline",
  },

  dropdownEditLink: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dropdownEditLinkText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  dropdownListWrap: {
    gap: 2,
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
  mutedTextLeft: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  yatraLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },
  yatraLinkRowFirst: {
    borderTopWidth: 0,
    paddingTop: 4,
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

  securityCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 18,
    gap: 12,
  },
  modalIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: homeTheme.fonts.bold,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  modalBody: {
    fontSize: 12.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  modalEmailPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  modalEmailText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  modalActionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  modalCancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalPrimaryBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  modalPrimaryBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.WHITE,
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
  deleteAccountBtn: {
    height: 40,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  deleteAccountBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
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
