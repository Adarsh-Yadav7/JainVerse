import {
  canOrganiserEditYatra,
  computeEffectiveYatraStatus,
  formatFoodArrangementsSummary,
  isoToDdmmyyyy,
  localTodayIso,
  validateSelectedLocation,
  validateYatraDateRange,
  YATRA_FOOD_OPTIONS,
  type FoodOptionKey,
  type SelectedLocation,
} from "@jain-yatra/shared";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  ImagePlus,
  Lock,
  Plus,
  QrCode,
  Rocket,
  Save,
  ShieldCheck,
  Trash2,
  Utensils,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { DateAutoInput } from "@/src/components/DateAutoInput";
import { StatePlacePicker } from "@/src/components/StatePlacePicker";
import { StorageImage } from "@/src/components/StorageImage";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import {
  InlineDocLink,
  LegalCheckboxRow,
  openLegalDocumentScreen,
} from "@/src/features/legal/LegalComponents";
import {
  fetchYatraComplianceStatus,
  recordYatraComplianceAcceptance,
  type YatraComplianceStatus,
} from "@/src/features/legal/legalService";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import {
  prepareImageForUpload,
  removeStorageFiles,
  rpc,
  uploadDocumentPdf,
  uploadImage,
} from "@/src/services/api";
import { fetchSavedLocation, resolveLocationId } from "@/src/services/locations";
import { homeTheme } from "@/src/theme";

type ItineraryDay = { day_number: number; title: string; details: string };

function formatItineraryText(days: ItineraryDay[], fallback: string): string {
  const nonEmpty = days.filter((d) => d.title.trim() || d.details.trim());
  if (nonEmpty.length === 0) return fallback.trim();
  return nonEmpty
    .map((d, idx) => {
      const head = `Day ${idx + 1}${d.title.trim() ? `: ${d.title.trim()}` : ""}`;
      return d.details.trim() ? `${head}\n${d.details.trim()}` : head;
    })
    .join("\n\n");
}

function buildMaterialSignature(params: {
  foodOptions: readonly FoodOptionKey[];
  foodOtherDetails: string;
  stay: string;
  transport: string;
  included: string;
  excluded: string;
  terms: string;
  departure: string;
  ret: string;
  price: string;
  itineraryText: string;
}): string {
  return JSON.stringify({
    foodOptions: [...params.foodOptions].sort(),
    foodOtherDetails: params.foodOtherDetails.trim(),
    stay: params.stay.trim(),
    transport: params.transport.trim(),
    included: params.included.trim(),
    excluded: params.excluded.trim(),
    terms: params.terms.trim(),
    departure: params.departure.trim(),
    ret: params.ret.trim(),
    price: params.price.trim(),
    itineraryText: params.itineraryText.trim(),
  });
}

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  autoCapitalize,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: "default" | "numeric";
  autoCapitalize?: "none" | "sentences";
  editable?: boolean;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline, !editable && styles.inputDisabled]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? "top" : "center"}
        editable={editable}
      />
    </View>
  );
}

export default function YatraEditor() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const params = useLocalSearchParams<{ id?: string }>();
  const { profile } = useSession();

  const [name, setName] = useState("");
  const [startingCityState, setStartingCityState] = useState<string | null>(null);
  const [startingCityPlace, setStartingCityPlace] = useState<SelectedLocation | null>(null);
  const [destinationState, setDestinationState] = useState<string | null>(null);
  const [destinationPlace, setDestinationPlace] = useState<SelectedLocation | null>(null);
  const [departure, setDeparture] = useState("");
  const [ret, setRet] = useState("");
  const [seats, setSeats] = useState("40");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [itinerary, setItinerary] = useState("");
  const [days, setDays] = useState<ItineraryDay[]>([{ day_number: 1, title: "", details: "" }]);
  const [stay, setStay] = useState("");
  const [transport, setTransport] = useState("");
  const [food, setFood] = useState("");
  const [foodOptions, setFoodOptions] = useState<FoodOptionKey[]>([]);
  const [foodOtherDetails, setFoodOtherDetails] = useState("");
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [terms, setTerms] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [upi, setUpi] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [itineraryPdfPath, setItineraryPdfPath] = useState<string | null>(null);

  const [complianceStatus, setComplianceStatus] = useState<YatraComplianceStatus | null>(null);
  const [initialMaterialSig, setInitialMaterialSig] = useState<string | null>(null);
  const [confirmFoodPolicy, setConfirmFoodPolicy] = useState(false);
  const [confirmAccuracy, setConfirmAccuracy] = useState(false);
  const [confirmAccommTransport, setConfirmAccommTransport] = useState(false);
  const [confirmCancellation, setConfirmCancellation] = useState(false);
  const [confirmResponsibility, setConfirmResponsibility] = useState(false);
  const prevMaterialChangedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yatraId, setYatraId] = useState<string | null>(params.id ?? null);
  const [yatraStatus, setYatraStatus] = useState<string>("draft");
  const [loadedDepartureIso, setLoadedDepartureIso] = useState<string | null>(null);
  const [loadedReturnIso, setLoadedReturnIso] = useState<string | null>(null);

  const effectiveStatus = yatraId
    ? computeEffectiveYatraStatus(yatraStatus, loadedDepartureIso, loadedReturnIso)
    : "draft";
  const isEditLocked = Boolean(
    yatraId && !canOrganiserEditYatra(yatraStatus, loadedDepartureIso, loadedReturnIso),
  );
  const isPublishedAlready = yatraStatus === "published" || yatraStatus === "registration_closed";

  const currentMaterialSig = useMemo(
    () =>
      buildMaterialSignature({
        foodOptions,
        foodOtherDetails,
        stay,
        transport,
        included,
        excluded,
        terms,
        departure,
        ret,
        price,
        itineraryText: formatItineraryText(days, itinerary),
      }),
    [
      foodOptions,
      foodOtherDetails,
      stay,
      transport,
      included,
      excluded,
      terms,
      departure,
      ret,
      price,
      days,
      itinerary,
    ],
  );

  const hasMaterialChanges = Boolean(
    initialMaterialSig !== null && currentMaterialSig !== initialMaterialSig,
  );
  const needsComplianceConfirmation =
    !yatraId || !complianceStatus?.is_current || hasMaterialChanges;

  useEffect(() => {
    if (hasMaterialChanges && !prevMaterialChangedRef.current) {
      setConfirmFoodPolicy(false);
      setConfirmAccuracy(false);
      setConfirmAccommTransport(false);
      setConfirmCancellation(false);
      setConfirmResponsibility(false);
    }
    prevMaterialChangedRef.current = hasMaterialChanges;
  }, [hasMaterialChanges]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        if (params.id) {
          await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: params.id }).catch(
            () => undefined,
          );
          const [{ data }, { data: dayRows }, compStatus] = await Promise.all([
            supabase.from("yatras").select("*").eq("id", params.id).maybeSingle(),
            supabase
              .from("yatra_days")
              .select("day_number, title, details")
              .eq("yatra_id", params.id)
              .order("day_number"),
            fetchYatraComplianceStatus(params.id).catch(() => null),
          ]);
          setComplianceStatus(compStatus);
          const loadedDays =
            dayRows && dayRows.length > 0
              ? (dayRows as ItineraryDay[])
              : [{ day_number: 1, title: "", details: "" }];
          setDays(loadedDays);

          if (data) {
            setName(data.name as string);
            const [savedCity, savedDest] = await Promise.all([
              fetchSavedLocation("city", data.starting_city_id as string | null),
              fetchSavedLocation("destination", data.destination_id as string | null),
            ]);
            setStartingCityState(savedCity?.state ?? null);
            setStartingCityPlace(savedCity?.place ?? null);
            setDestinationState(savedDest?.state ?? null);
            setDestinationPlace(savedDest?.place ?? null);
            setLoadedDepartureIso((data.departure_date as string | null) ?? null);
            setLoadedReturnIso((data.return_date as string | null) ?? null);
            const depDisp = isoToDdmmyyyy(data.departure_date as string);
            const retDisp = isoToDdmmyyyy(data.return_date as string);
            setDeparture(depDisp);
            setRet(retDisp);
            setSeats(String(data.total_seats));
            const priceStr = String(data.package_price);
            setPrice(priceStr);
            setDescription((data.description as string | null) ?? "");
            const itinStr = (data.itinerary_text as string | null) ?? "";
            setItinerary(itinStr);
            const stayStr = (data.accommodation as string | null) ?? "";
            const transportStr = (data.transportation as string | null) ?? "";
            const foodStr = (data.food as string | null) ?? "";
            const rawOpts = Array.isArray(data.food_options)
              ? (data.food_options as FoodOptionKey[])
              : [];
            const otherDet = (data.food_other_details as string | null) ?? "";
            const incStr = (data.inclusions as string | null) ?? "";
            const excStr = (data.exclusions as string | null) ?? "";
            const termsStr = (data.terms as string | null) ?? "";
            setStay(stayStr);
            setTransport(transportStr);
            setFood(foodStr);
            setFoodOptions(rawOpts);
            setFoodOtherDetails(otherDet);
            setIncluded(incStr);
            setExcluded(excStr);
            setTerms(termsStr);
            setMinAge(data.min_age ? String(data.min_age) : "");
            setMaxAge(data.max_age ? String(data.max_age) : "");
            setUpi((data.upi_id as string | null) ?? "");
            setQrPath((data.upi_qr_path as string | null) ?? null);
            setCover((data.cover_path as string | null) ?? null);
            setItineraryPdfPath((data.itinerary_pdf_path as string | null) ?? null);
            setYatraStatus((data.status as string | null) ?? "draft");

            setInitialMaterialSig(
              buildMaterialSignature({
                foodOptions: rawOpts,
                foodOtherDetails: otherDet,
                stay: stayStr,
                transport: transportStr,
                included: incStr,
                excluded: excStr,
                terms: termsStr,
                departure: depDisp,
                ret: retDisp,
                price: priceStr,
                itineraryText: formatItineraryText(loadedDays, itinStr),
              }),
            );
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id]);

  function validate(forPublish = false): string | null {
    if (!profile?.organiserId) return "Organiser account not found.";
    if (!name.trim()) return "Yatra name is required.";
    const cityProblem = validateSelectedLocation({
      label: "Starting city",
      selectedState: startingCityState,
      selectedPlace: startingCityPlace,
      required: true,
    });
    if (cityProblem) return cityProblem;
    const destProblem = validateSelectedLocation({
      label: "Destination",
      selectedState: destinationState,
      selectedPlace: destinationPlace,
      required: true,
    });
    if (destProblem) return destProblem;
    const enforceFutureDeparture =
      forPublish || !yatraId || yatraStatus === "draft" || yatraStatus === "pending_review";
    const dateCheck = validateYatraDateRange(
      departure,
      ret,
      enforceFutureDeparture ? { minDepartureIso: localTodayIso() } : undefined,
    );
    if (!dateCheck.ok) return dateCheck.error;
    const seatNum = Number(seats);
    if (!Number.isInteger(seatNum) || seatNum <= 0) {
      return "Total seats must be a whole number above 0.";
    }
    const priceNum = Number(price);
    if (price.trim() === "" || Number.isNaN(priceNum) || priceNum < 0) {
      return "Enter a valid package price.";
    }
    const min = minAge.trim() ? Number(minAge) : null;
    const max = maxAge.trim() ? Number(maxAge) : null;
    if (min !== null && (Number.isNaN(min) || min < 0)) return "Minimum age must be 0 or higher.";
    if (max !== null && (Number.isNaN(max) || max < 0)) return "Maximum age must be 0 or higher.";
    if (min !== null && max !== null && min > max) return "Minimum age cannot exceed maximum age.";

    if (forPublish || isPublishedAlready) {
      if (foodOptions.length === 0) {
        return "Select at least one meal arrangement option under Food & Dietary Compliance.";
      }
      if (foodOptions.includes("other") && !foodOtherDetails.trim()) {
        return "Describe the other dietary arrangements before continuing.";
      }
      if (
        needsComplianceConfirmation &&
        !(
          confirmFoodPolicy &&
          confirmAccuracy &&
          confirmAccommTransport &&
          confirmCancellation &&
          confirmResponsibility
        )
      ) {
        return "Please select all Food & Dietary Policy and Yatra compliance confirmations.";
      }
    }
    return null;
  }

  async function syncItineraryDays(targetYatraId: string) {
    const cleanDays = days
      .map((d, index) => ({
        yatra_id: targetYatraId,
        day_number: index + 1,
        title: d.title.trim(),
        details: d.details.trim(),
      }))
      .filter((d) => d.title || d.details);

    await supabase.from("yatra_days").delete().eq("yatra_id", targetYatraId);
    if (cleanDays.length > 0) {
      const { error: dayErr } = await supabase.from("yatra_days").insert(cleanDays);
      if (dayErr) throw dayErr;
    }
  }

  function payload(resolvedCityId: string, resolvedDestinationId: string) {
    const dateRange = validateYatraDateRange(departure, ret);
    if (!dateRange.ok) {
      throw new Error(dateRange.error);
    }
    return {
      name: name.trim(),
      starting_city_id: resolvedCityId,
      destination_id: resolvedDestinationId,
      departure_date: dateRange.departureIso,
      return_date: dateRange.returnIso,
      total_seats: Number(seats),
      package_price: Number(price),
      description: description.trim(),
      itinerary_text: formatItineraryText(days, itinerary),
      accommodation: stay.trim(),
      transportation: transport.trim(),
      food_options: foodOptions,
      food_other_details: foodOptions.includes("other") ? foodOtherDetails.trim() : null,
      food:
        foodOptions.length > 0
          ? formatFoodArrangementsSummary(foodOptions, foodOtherDetails, food)
          : food.trim(),
      inclusions: included.trim(),
      exclusions: excluded.trim(),
      terms: terms.trim(),
      min_age: minAge.trim() ? Number(minAge) : null,
      max_age: maxAge.trim() ? Number(maxAge) : null,
      upi_id: upi.trim(),
      upi_qr_path: qrPath,
      cover_path: cover,
      itinerary_pdf_path: itineraryPdfPath,
      updated_at: new Date().toISOString(),
    };
  }

  async function save(forPublish = false): Promise<string | null> {
    if (isEditLocked) {
      setError("Editing is locked once the Yatra has started or completed.");
      return null;
    }
    setError(null);
    setStatusMessage(null);
    const problem = validate(forPublish);
    if (problem) {
      setError(problem);
      return null;
    }
    setBusy(true);
    try {
      const [resolvedCityId, resolvedDestinationId] = await Promise.all([
        resolveLocationId("city", startingCityPlace),
        resolveLocationId("destination", destinationPlace),
      ]);
      if (!resolvedCityId || !resolvedDestinationId) {
        throw new Error("Select verified places for Starting city and Destination.");
      }
      if (startingCityPlace) {
        setStartingCityPlace({ ...startingCityPlace, id: resolvedCityId });
      }
      if (destinationPlace) {
        setDestinationPlace({ ...destinationPlace, id: resolvedDestinationId });
      }
      const body = {
        ...payload(resolvedCityId, resolvedDestinationId),
        organiser_id: profile!.organiserId,
      };
      let targetId = yatraId;
      if (targetId) {
        const { error: updateError } = await supabase.from("yatras").update(body).eq("id", targetId);
        if (updateError) throw updateError;
      } else {
        const { data, error: insertError } = await supabase
          .from("yatras")
          .insert(body)
          .select("id")
          .single();
        if (insertError) throw insertError;
        targetId = data.id as string;
        setYatraId(targetId);
      }
      await syncItineraryDays(targetId);

      if ((forPublish || isPublishedAlready) && needsComplianceConfirmation) {
        await recordYatraComplianceAcceptance({
          yatraId: targetId,
          vegetarianMeal: confirmFoodPolicy,
          dietaryDisclosure: confirmFoodPolicy,
          listingAccuracy: confirmAccuracy,
          accommodationTransport: confirmAccommTransport,
          cancellationPolicy: confirmCancellation,
          organiserResponsibility: confirmResponsibility,
        });
        const refreshed = await fetchYatraComplianceStatus(targetId).catch(() => null);
        setComplianceStatus(refreshed);
        setInitialMaterialSig(currentMaterialSig);
        setConfirmFoodPolicy(false);
        setConfirmAccuracy(false);
        setConfirmAccommTransport(false);
        setConfirmCancellation(false);
        setConfirmResponsibility(false);
      } else if (isPublishedAlready) {
        setInitialMaterialSig(currentMaterialSig);
      }

      setStatusMessage(
        isPublishedAlready
          ? needsComplianceConfirmation
            ? "Published Yatra updated and compliance confirmation recorded."
            : "Yatra changes saved."
          : "Draft saved.",
      );
      return targetId;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Yatra.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (isEditLocked) {
      setError("This Yatra can no longer be edited or published.");
      return;
    }
    setError(null);
    setStatusMessage(null);
    const savedId = await save(true);
    if (!savedId) return;
    if (isPublishedAlready) return;
    setBusy(true);
    try {
      const nextStatus = await rpc<string>("publish_yatra", { p_yatra_id: savedId });
      const dateRange = validateYatraDateRange(departure, ret, { minDepartureIso: localTodayIso() });
      if (!dateRange.ok) {
        throw new Error(dateRange.error);
      }
      router.replace({
        pathname: "/organiser/yatra/published",
        params: {
          id: savedId,
          name: name.trim(),
          startingCity: startingCityPlace?.name ?? "",
          destination: destinationPlace?.name ?? "",
          departureDate: dateRange.departureIso,
          returnDate: dateRange.returnIso,
          seats: seats.trim(),
          price: price.trim(),
          status: nextStatus,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish.");
    } finally {
      setBusy(false);
    }
  }

  async function pick(kind: "cover" | "qr") {
    if (isEditLocked) {
      setError("Editing is locked once the Yatra has started or completed.");
      return;
    }
    setError(null);
    setStatusMessage(null);
    let targetId = yatraId;
    if (!targetId) {
      targetId = await save();
      if (!targetId) return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    try {
      const asset = picked.assets[0];
      const prepared = await prepareImageForUpload(asset, kind);
      const path = `${targetId}/${kind}-${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
      const patch = kind === "cover" ? { cover_path: path } : { upi_qr_path: path };
      const { error: updErr } = await supabase.from("yatras").update(patch).eq("id", targetId);
      if (updErr) throw updErr;
      if (kind === "cover") setCover(path);
      else setQrPath(path);
      setStatusMessage(kind === "cover" ? "Cover image uploaded." : "Payment QR uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload image.");
    } finally {
      setBusy(false);
    }
  }

  async function pickItineraryPdf() {
    if (isEditLocked) {
      setError("Editing is locked once the Yatra has started or completed.");
      return;
    }
    setError(null);
    setStatusMessage(null);
    let targetId = yatraId;
    if (!targetId) {
      targetId = await save();
      if (!targetId) return;
    }
    const picked = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return;
    const asset = picked.assets[0];
    setBusy(true);
    try {
      const path = `${targetId}/itinerary-${Date.now()}.pdf`;
      await uploadDocumentPdf("yatra-media", path, asset.uri);
      const { error: updErr } = await supabase
        .from("yatras")
        .update({ itinerary_pdf_path: path })
        .eq("id", targetId);
      if (updErr) throw updErr;
      if (itineraryPdfPath && itineraryPdfPath !== path) {
        void removeStorageFiles("yatra-media", [itineraryPdfPath]).catch(() => {});
      }
      setItineraryPdfPath(path);
      setStatusMessage("Itinerary PDF uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload itinerary PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function removeItineraryPdf() {
    if (isEditLocked) {
      setError("Editing is locked once the Yatra has started or completed.");
      return;
    }
    if (!itineraryPdfPath) return;
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const oldPath = itineraryPdfPath;
      if (yatraId) {
        const { error: updErr } = await supabase
          .from("yatras")
          .update({ itinerary_pdf_path: null })
          .eq("id", yatraId);
        if (updErr) throw updErr;
      }
      void removeStorageFiles("yatra-media", [oldPath]).catch(() => {});
      setItineraryPdfPath(null);
      setStatusMessage("Itinerary PDF removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove itinerary PDF.");
    } finally {
      setBusy(false);
    }
  }

  function updateDay(index: number, patch: Partial<ItineraryDay>) {
    setDays((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  const stickyBarClearance = Math.max(insets.bottom, 14) + 84;

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: stickyBarClearance }]}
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
            <View style={styles.heroTitleRow}>
              <Text style={styles.pageTitle}>
                {isEditLocked ? "View Yatra" : yatraId ? "Edit Yatra" : "Create New Yatra"}
              </Text>
              {yatraId ? (
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>{effectiveStatus.replace(/_/g, " ")}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.pageSubtitle}>
              Set route, dates, day-wise itinerary, inclusions, and UPI collection details.
            </Text>
          </LinearGradient>

          <View style={styles.body}>
            {isEditLocked ? (
              <View style={styles.lockBanner}>
                <Lock size={16} color="#92400E" strokeWidth={2.2} />
                <Text style={styles.lockBannerText}>
                  Editing is locked because this Yatra is {effectiveStatus.replace(/_/g, " ")}.
                  Yatra details and itinerary can only be edited before the departure date.
                </Text>
              </View>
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

            {loading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={styles.stateSub}>Loading Yatra editor...</Text>
              </View>
            ) : (
              <>
                <View style={styles.sectionCard} pointerEvents={isEditLocked ? "none" : "auto"}>
                  <Text style={styles.sectionTitle}>Basic Details & Route</Text>
                  <InputField
                    label="Yatra name *"
                    value={name}
                    onChangeText={setName}
                    editable={!isEditLocked}
                  />

                  <StatePlacePicker
                    label="Starting city *"
                    kind="city"
                    selectedState={startingCityState}
                    selectedPlace={startingCityPlace}
                    onChangeState={setStartingCityState}
                    onChangePlace={setStartingCityPlace}
                    placePlaceholder="Type departure city or town..."
                  />

                  <StatePlacePicker
                    label="Destination *"
                    kind="destination"
                    selectedState={destinationState}
                    selectedPlace={destinationPlace}
                    onChangeState={setDestinationState}
                    onChangePlace={setDestinationPlace}
                    placePlaceholder="Type destination city, town, or tirth..."
                  />
                </View>

                <View style={styles.sectionCard} pointerEvents={isEditLocked ? "none" : "auto"}>
                  <Text style={styles.sectionTitle}>Dates, Capacity & Pricing</Text>
                  <DateAutoInput
                    label="Departure date * (DD-MM-YYYY)"
                    value={departure}
                    onChangeText={setDeparture}
                  />
                  <DateAutoInput
                    label="Return date * (DD-MM-YYYY)"
                    value={ret}
                    onChangeText={setRet}
                  />

                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <InputField
                        label="Total seats *"
                        keyboardType="numeric"
                        value={seats}
                        onChangeText={setSeats}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <InputField
                        label="Price / person (₹) *"
                        keyboardType="numeric"
                        value={price}
                        onChangeText={setPrice}
                      />
                    </View>
                  </View>

                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <InputField
                        label="Min age (optional)"
                        keyboardType="numeric"
                        value={minAge}
                        onChangeText={setMinAge}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <InputField
                        label="Max age (optional)"
                        keyboardType="numeric"
                        value={maxAge}
                        onChangeText={setMaxAge}
                      />
                    </View>
                  </View>

                  <InputField
                    label="Description"
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    placeholder="Overview of the pilgrimage experience"
                  />
                </View>

                <View style={styles.sectionCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.sectionTitle}>Day-wise Itinerary</Text>
                    {!isEditLocked ? (
                      <Pressable
                        onPress={() =>
                          setDays((prev) => [
                            ...prev,
                            { day_number: prev.length + 1, title: "", details: "" },
                          ])
                        }
                        style={({ pressed }) => [styles.addDayBtn, pressed && { opacity: 0.8 }]}
                      >
                        <Plus size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.4} />
                        <Text style={styles.addDayText}>Add day</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {days.map((day, idx) => (
                    <View key={idx} style={styles.dayBox}>
                      <View style={styles.rowBetween}>
                        <View style={styles.dayBadge}>
                          <Text style={styles.dayHeading}>Day {idx + 1}</Text>
                        </View>
                        {!isEditLocked && days.length > 1 ? (
                          <Pressable
                            onPress={() => setDays((prev) => prev.filter((_, i) => i !== idx))}
                            style={styles.removeDayBtn}
                            hitSlop={8}
                          >
                            <Trash2 size={14} color="#B4233C" strokeWidth={2} />
                            <Text style={styles.removeDayText}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>

                      <TextInput
                        style={[styles.input, isEditLocked && styles.inputDisabled]}
                        placeholder="Day title (e.g. Arrival & Darshan)"
                        placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                        value={day.title}
                        onChangeText={(text) => updateDay(idx, { title: text })}
                        editable={!isEditLocked}
                      />
                      <TextInput
                        style={[styles.input, styles.dayDetailsInput, isEditLocked && styles.inputDisabled]}
                        placeholder="Activities, darshan timings, travel notes"
                        placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                        value={day.details}
                        onChangeText={(text) => updateDay(idx, { details: text })}
                        multiline
                        textAlignVertical="top"
                        editable={!isEditLocked}
                      />
                    </View>
                  ))}

                  <View style={styles.pdfDivider}>
                    <View style={styles.pdfHeaderText}>
                      <Text style={styles.fieldLabel}>
                        Customised Itinerary PDF (optional)
                      </Text>
                      <Text style={styles.pdfSub}>
                        Travellers can download and read this brochure before tapping I'm Interested.
                      </Text>
                    </View>

                    {itineraryPdfPath ? (
                      <View style={styles.pdfAttachedCard}>
                        <View style={styles.pdfAttachedRow}>
                          <View style={styles.pdfIconBox}>
                            <FileText size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.pdfTitle} numberOfLines={1}>
                              Customised Itinerary.pdf
                            </Text>
                            <Text style={styles.pdfSub} numberOfLines={1}>
                              Ready for travellers to download
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              const url = mediaUrl(itineraryPdfPath);
                              if (url) void Linking.openURL(url);
                            }}
                            hitSlop={8}
                            style={({ pressed }) => [styles.pdfPreviewLink, pressed && { opacity: 0.75 }]}
                          >
                            <Text style={styles.pdfPreviewLinkText}>Preview</Text>
                          </Pressable>
                        </View>

                        {!isEditLocked ? (
                          <View style={styles.pdfBtnRow}>
                            <Pressable
                              onPress={() => void pickItineraryPdf()}
                              disabled={busy}
                              style={({ pressed }) => [
                                styles.secondaryActionBtn,
                                { flex: 1 },
                                pressed && { opacity: 0.85 },
                                busy && { opacity: 0.6 },
                              ]}
                            >
                              <FileText size={15} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                              <Text style={styles.secondaryActionText}>Replace PDF</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => void removeItineraryPdf()}
                              disabled={busy}
                              style={({ pressed }) => [
                                styles.pdfRemoveBtn,
                                pressed && { opacity: 0.85 },
                                busy && { opacity: 0.6 },
                              ]}
                            >
                              <Trash2 size={14} color="#B4233C" strokeWidth={2} />
                              <Text style={styles.removeDayText}>Remove</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    ) : !isEditLocked ? (
                      <Pressable
                        onPress={() => void pickItineraryPdf()}
                        disabled={busy}
                        style={({ pressed }) => [
                          styles.secondaryActionBtn,
                          pressed && { opacity: 0.85 },
                          busy && { opacity: 0.6 },
                        ]}
                      >
                        <FileText size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                        <Text style={styles.secondaryActionText}>
                          Upload itinerary PDF (optional)
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Travel, Stay & Policies</Text>
                  <InputField
                    label="Accommodation"
                    value={stay}
                    onChangeText={setStay}
                    editable={!isEditLocked}
                  />
                  <InputField
                    label="Transportation"
                    value={transport}
                    onChangeText={setTransport}
                    editable={!isEditLocked}
                  />
                  <InputField
                    label="Included"
                    value={included}
                    onChangeText={setIncluded}
                    multiline
                    editable={!isEditLocked}
                  />
                  <InputField
                    label="Excluded"
                    value={excluded}
                    onChangeText={setExcluded}
                    multiline
                    editable={!isEditLocked}
                  />
                  <InputField
                    label="Cancellation & refund policy *"
                    value={terms}
                    onChangeText={setTerms}
                    multiline
                    editable={!isEditLocked}
                    placeholder="Specify deadlines, applicable deductions, and refund process"
                  />
                </View>

                <View style={styles.sectionCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.complianceHead}>
                      <Utensils size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                      <Text style={styles.sectionTitle}>Food & Dietary Compliance</Text>
                    </View>
                    <Pressable
                      onPress={() => openLegalDocumentScreen("food_dietary_policy")}
                      hitSlop={8}
                    >
                      <Text style={styles.policyLinkText}>Read Policy</Text>
                    </Pressable>
                  </View>

                  <View style={styles.foodNoticeBox}>
                    <Text style={styles.foodNoticeText}>
                      • Vegetarian does not automatically mean Jain.{"\n"}
                      • Organisers must accurately disclose actual meal arrangements.{"\n"}
                      • All meals arranged, supplied, or included in JainVerse Yatras must meet the
                      exclusively vegetarian requirement (no meat, poultry, fish, seafood, or eggs).
                      {"\n"}• You must use exclusively vegetarian establishments for meals represented
                      as JainVerse Yatra meals.
                    </Text>
                  </View>

                  <Text style={styles.fieldLabel}>Meal arrangements provided * (select all that apply)</Text>
                  <View style={{ gap: 8 }}>
                    {YATRA_FOOD_OPTIONS.map((opt) => {
                      const selected = foodOptions.includes(opt.key);
                      return (
                        <LegalCheckboxRow
                          key={opt.key}
                          checked={selected}
                          disabled={isEditLocked || busy}
                          accessibilityLabel={opt.label}
                          onToggle={() => {
                            if (isEditLocked) return;
                            setFoodOptions((prev) =>
                              prev.includes(opt.key)
                                ? prev.filter((k) => k !== opt.key)
                                : [...prev, opt.key],
                            );
                            if (error) setError(null);
                          }}
                        >
                          <Text style={styles.optionTitle}>{opt.label}</Text>
                          <Text style={styles.optionSub}>{opt.helper}</Text>
                        </LegalCheckboxRow>
                      );
                    })}
                  </View>

                  {foodOptions.includes("other") ? (
                    <InputField
                      label="Other dietary arrangements description *"
                      value={foodOtherDetails}
                      onChangeText={setFoodOtherDetails}
                      multiline
                      editable={!isEditLocked}
                      placeholder="Describe the exact vegetarian meal arrangements provided"
                    />
                  ) : null}

                  {!needsComplianceConfirmation && complianceStatus?.is_current ? (
                    <View style={styles.complianceValidBox}>
                      <ShieldCheck size={16} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
                      <Text style={styles.complianceValidText}>
                        Food & Dietary compliance confirmed (Revision #{complianceStatus.latest_revision}
                        ). If you make material changes to food, travel, stay, dates, pricing, or
                        cancellation terms, re-confirmation will be required.
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 9, marginTop: 4 }}>
                      <Text style={styles.fieldLabel}>
                        {hasMaterialChanges && complianceStatus?.has_compliance_record
                          ? "Updated details detected — please confirm all compliance statements *"
                          : "Mandatory Yatra & Food Policy confirmations *"}
                      </Text>

                      <LegalCheckboxRow
                        checked={confirmFoodPolicy}
                        onToggle={() => {
                          setConfirmFoodPolicy((v) => !v);
                          if (error) setError(null);
                        }}
                        disabled={isEditLocked || busy}
                        accessibilityLabel="Confirm Food and Dietary Policy and exclusively vegetarian meals"
                      >
                        <Text style={styles.complianceCheckText}>
                          I have read and agree to the JainVerse{" "}
                          <InlineDocLink
                            label="Food & Dietary Policy"
                            documentKey="food_dietary_policy"
                          />
                          . I confirm that all meals arranged, supplied or included in this Yatra
                          meet JainVerse&apos;s exclusively vegetarian requirement.
                        </Text>
                      </LegalCheckboxRow>

                      <LegalCheckboxRow
                        checked={confirmAccuracy}
                        onToggle={() => {
                          setConfirmAccuracy((v) => !v);
                          if (error) setError(null);
                        }}
                        disabled={isEditLocked || busy}
                        accessibilityLabel="Confirm itinerary, dates, pricing, inclusions and exclusions are accurate"
                      >
                        <Text style={styles.complianceCheckText}>
                          I confirm that the itinerary, dates, pricing, inclusions and exclusions
                          are accurate.
                        </Text>
                      </LegalCheckboxRow>

                      <LegalCheckboxRow
                        checked={confirmAccommTransport}
                        onToggle={() => {
                          setConfirmAccommTransport((v) => !v);
                          if (error) setError(null);
                        }}
                        disabled={isEditLocked || busy}
                        accessibilityLabel="Confirm accurate accommodation and transport details"
                      >
                        <Text style={styles.complianceCheckText}>
                          I have provided accurate accommodation and transport details.
                        </Text>
                      </LegalCheckboxRow>

                      <LegalCheckboxRow
                        checked={confirmCancellation}
                        onToggle={() => {
                          setConfirmCancellation((v) => !v);
                          if (error) setError(null);
                        }}
                        disabled={isEditLocked || busy}
                        accessibilityLabel="Confirm accurate cancellation and refund terms"
                      >
                        <Text style={styles.complianceCheckText}>
                          I have provided accurate cancellation and refund terms.
                        </Text>
                      </LegalCheckboxRow>

                      <LegalCheckboxRow
                        checked={confirmResponsibility}
                        onToggle={() => {
                          setConfirmResponsibility((v) => !v);
                          if (error) setError(null);
                        }}
                        disabled={isEditLocked || busy}
                        accessibilityLabel="Confirm organiser responsibility for planning and conducting Yatra"
                      >
                        <Text style={styles.complianceCheckText}>
                          I understand that I am responsible for planning and conducting this Yatra
                          and complying with applicable laws.
                        </Text>
                      </LegalCheckboxRow>
                    </View>
                  )}
                </View>

                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Media & Payment</Text>
                  <InputField
                    label="UPI ID override (optional — uses account UPI by default)"
                    value={upi}
                    onChangeText={setUpi}
                    autoCapitalize="none"
                    editable={!isEditLocked}
                  />

                  {cover ? (
                    <View style={styles.previewWrap}>
                      <Text style={styles.fieldLabel}>Cover preview</Text>
                      <StorageImage
                        path={cover}
                        style={styles.coverPreview}
                        contentFit="cover"
                        fallback={
                          <Text style={styles.fallbackText}>
                            Stored cover image could not be loaded. Re-upload below.
                          </Text>
                        }
                      />
                    </View>
                  ) : null}

                  {!isEditLocked ? (
                    <Pressable
                      onPress={() => void pick("cover")}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.secondaryActionBtn,
                        pressed && { opacity: 0.85 },
                        busy && { opacity: 0.6 },
                      ]}
                    >
                      <ImagePlus size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                      <Text style={styles.secondaryActionText}>
                        {cover ? "Replace cover image" : "Upload cover image"}
                      </Text>
                    </Pressable>
                  ) : null}

                  {qrPath ? (
                    <View style={styles.previewWrap}>
                      <Text style={styles.fieldLabel}>Payment QR preview</Text>
                      <StorageImage
                        path={qrPath}
                        style={styles.qrPreview}
                        contentFit="contain"
                        fallback={
                          <Text style={styles.fallbackText}>
                            Stored QR image could not be loaded. Re-upload below.
                          </Text>
                        }
                      />
                    </View>
                  ) : null}

                  {!isEditLocked ? (
                    <Pressable
                      onPress={() => void pick("qr")}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.secondaryActionBtn,
                        pressed && { opacity: 0.85 },
                        busy && { opacity: 0.6 },
                      ]}
                    >
                      <QrCode size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
                      <Text style={styles.secondaryActionText}>
                        Upload Yatra QR override (optional)
                      </Text>
                    </Pressable>
                  ) : null}

                  {yatraId ? (
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: "/yatra/[id]", params: { id: yatraId } })
                      }
                      style={({ pressed }) => [
                        styles.secondaryActionBtn,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <ExternalLink
                        size={16}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                        strokeWidth={2}
                      />
                      <Text style={styles.secondaryActionText}>Preview public page</Text>
                    </Pressable>
                  ) : null}
                </View>

                {error ? (
                  <View style={styles.errorCard}>
                    <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                {statusMessage ? (
                  <View style={styles.successBox}>
                    <CheckCircle2 size={16} color={homeTheme.colors.SUCCESS} strokeWidth={2.2} />
                    <Text style={styles.successText}>{statusMessage}</Text>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      {!loading && !isEditLocked ? (
        <View
          style={[
            styles.stickyFooter,
            { paddingBottom: Math.max(insets.bottom, 14) },
          ]}
        >
          {!isPublishedAlready ? (
            <Pressable
              onPress={() => void save(false)}
              disabled={busy}
              style={({ pressed }) => [
                styles.saveDraftBtn,
                pressed && { opacity: 0.85 },
                busy && { opacity: 0.6 },
              ]}
            >
              <Save size={16} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
              <Text style={styles.saveDraftText}>Save draft</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => void publish()}
            disabled={busy}
            style={({ pressed }) => [
              styles.publishBtn,
              pressed && { opacity: 0.9 },
              busy && { opacity: 0.6 },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
            ) : (
              <>
                <Rocket size={16} color={homeTheme.colors.WHITE} strokeWidth={2.2} />
                <Text style={styles.publishText}>
                  {isPublishedAlready
                    ? needsComplianceConfirmation
                      ? "Confirm & Save Changes"
                      : "Save Changes"
                    : "Confirm & Publish Yatra"}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}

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
  scrollContent: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 3,
  },
  heroTitleRow: {
    flexDirection: "row",
    alignItems: "center",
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
  statusPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
    textTransform: "capitalize",
  },
  pageSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 12,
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
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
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
  lockBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF7E6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F5D999",
  },
  lockBannerText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: "#92400E",
  },
  sectionCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    gap: 11,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  sectionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  fieldGroup: {
    gap: 4,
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
    lineHeight: 17,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  inputMultiline: {
    minHeight: 78,
    paddingTop: 10,
  },
  inputDisabled: {
    opacity: 0.72,
  },
  dayDetailsInput: {
    minHeight: 68,
    paddingTop: 9,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  addDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  addDayText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dayBox: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F2EFF6",
  },
  dayBadge: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  dayHeading: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  removeDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  removeDayText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: "#B4233C",
  },
  previewWrap: {
    gap: 5,
  },
  coverPreview: {
    width: "100%",
    height: 160,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  qrPreview: {
    width: "100%",
    height: 170,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  fallbackText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    color: homeTheme.colors.SECONDARY_TEXT,
    paddingVertical: 6,
  },
  secondaryActionBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#E0D4F7",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryActionText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  pdfDivider: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F2EFF6",
    gap: 10,
  },
  pdfHeaderText: {
    gap: 2,
  },
  pdfSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pdfAttachedCard: {
    backgroundColor: "#FAF8FE",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E4DAF6",
    padding: 11,
    gap: 10,
  },
  pdfAttachedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pdfIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  pdfTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  pdfPreviewLink: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  pdfPreviewLinkText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  pdfBtnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pdfRemoveBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.97)",
    borderTopWidth: 1,
    borderTopColor: homeTheme.colors.BORDER,
    paddingHorizontal: 18,
    paddingTop: 11,
    flexDirection: "row",
    gap: 10,
  },
  saveDraftBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 13,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#D8C8F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  saveDraftText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  publishBtn: {
    flex: 1.2,
    minHeight: 44,
    borderRadius: 13,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  publishText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  complianceHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  policyLinkText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
    textDecorationLine: "underline",
  },
  foodNoticeBox: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DFD3F7",
    padding: 11,
  },
  foodNoticeText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 17.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  optionTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  optionSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  complianceValidBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#ECFDF3",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    padding: 11,
  },
  complianceValidText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: homeTheme.colors.SUCCESS,
  },
  complianceCheckText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
});
