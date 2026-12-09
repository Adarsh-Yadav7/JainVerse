import {
  isoToDdmmyyyy,
  localTodayIso,
  validateSelectedLocation,
  validateYatraDateRange,
  type SelectedLocation,
} from "@jain-yatra/shared";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { DateAutoInput } from "@/src/components/DateAutoInput";
import { StatePlacePicker } from "@/src/components/StatePlacePicker";
import { StorageImage } from "@/src/components/StorageImage";
import { Button, Card, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { detectImageExtension, rpc, uploadImage } from "@/src/services/api";
import { fetchSavedLocation, resolveLocationId } from "@/src/services/locations";
import { colors } from "@/src/theme";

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

export default function YatraEditor() {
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
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [terms, setTerms] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [upi, setUpi] = useState("");
  const [qrPath, setQrPath] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yatraId, setYatraId] = useState<string | null>(params.id ?? null);
  const [yatraStatus, setYatraStatus] = useState<string>("draft");

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        if (params.id) {
          const [{ data }, { data: dayRows }] = await Promise.all([
            supabase.from("yatras").select("*").eq("id", params.id).maybeSingle(),
            supabase
              .from("yatra_days")
              .select("day_number, title, details")
              .eq("yatra_id", params.id)
              .order("day_number"),
          ]);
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
            setDeparture(isoToDdmmyyyy(data.departure_date as string));
            setRet(isoToDdmmyyyy(data.return_date as string));
            setSeats(String(data.total_seats));
            setPrice(String(data.package_price));
            setDescription((data.description as string | null) ?? "");
            setItinerary((data.itinerary_text as string | null) ?? "");
            setStay((data.accommodation as string | null) ?? "");
            setTransport((data.transportation as string | null) ?? "");
            setFood((data.food as string | null) ?? "");
            setIncluded((data.inclusions as string | null) ?? "");
            setExcluded((data.exclusions as string | null) ?? "");
            setTerms((data.terms as string | null) ?? "");
            setMinAge(data.min_age ? String(data.min_age) : "");
            setMaxAge(data.max_age ? String(data.max_age) : "");
            setUpi((data.upi_id as string | null) ?? "");
            setQrPath((data.upi_qr_path as string | null) ?? null);
            setCover((data.cover_path as string | null) ?? null);
            setYatraStatus((data.status as string | null) ?? "draft");
          }
          if (dayRows && dayRows.length > 0) {
            setDays(dayRows as ItineraryDay[]);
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
    if (!Number.isInteger(seatNum) || seatNum <= 0) return "Total seats must be a whole number above 0.";
    const priceNum = Number(price);
    if (price.trim() === "" || Number.isNaN(priceNum) || priceNum < 0) return "Enter a valid package price.";
    const min = minAge.trim() ? Number(minAge) : null;
    const max = maxAge.trim() ? Number(maxAge) : null;
    if (min !== null && (Number.isNaN(min) || min < 0)) return "Minimum age must be 0 or higher.";
    if (max !== null && (Number.isNaN(max) || max < 0)) return "Maximum age must be 0 or higher.";
    if (min !== null && max !== null && min > max) return "Minimum age cannot exceed maximum age.";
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
      food: food.trim(),
      inclusions: included.trim(),
      exclusions: excluded.trim(),
      terms: terms.trim(),
      min_age: minAge.trim() ? Number(minAge) : null,
      max_age: maxAge.trim() ? Number(maxAge) : null,
      upi_id: upi.trim(),
      upi_qr_path: qrPath,
      cover_path: cover,
      updated_at: new Date().toISOString(),
    };
  }

  async function save(forPublish = false): Promise<string | null> {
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
      setStatusMessage("Draft saved.");
      return targetId;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    setError(null);
    setStatusMessage(null);
    const savedId = await save(true);
    if (!savedId) return;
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
    setError(null);
    setStatusMessage(null);
    let targetId = yatraId;
    if (!targetId) {
      targetId = await save();
      if (!targetId) return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true);
    try {
      const asset = picked.assets[0];
      const ext = detectImageExtension(asset);
      const path = `${targetId}/${kind}-${Date.now()}.${ext}`;
      await uploadImage("yatra-media", path, asset.uri, { base64: asset.base64 });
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

  function updateDay(index: number, patch: Partial<ItineraryDay>) {
    setDays((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <Title>{yatraId ? "Edit yatra" : "New yatra"}</Title>

      {loading ? (
        <Card>
          <ActivityIndicator color={colors.purple} />
          <Muted>Loading Yatra editor…</Muted>
        </Card>
      ) : (
        <>
          <Field label="Yatra name *" value={name} onChangeText={setName} />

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
          <Field label="Total seats *" keyboardType="numeric" value={seats} onChangeText={setSeats} />
          <Field label="Price per person (₹) *" keyboardType="numeric" value={price} onChangeText={setPrice} />
          <Field label="Minimum age (optional)" keyboardType="numeric" value={minAge} onChangeText={setMinAge} />
          <Field label="Maximum age (optional)" keyboardType="numeric" value={maxAge} onChangeText={setMaxAge} />
          <Field label="Description" value={description} onChangeText={setDescription} multiline />

          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Day-wise itinerary</Text>
              <Pressable
                onPress={() =>
                  setDays((prev) => [
                    ...prev,
                    { day_number: prev.length + 1, title: "", details: "" },
                  ])
                }
                style={styles.addDayBtn}
              >
                <Text style={styles.addDayText}>+ Add day</Text>
              </Pressable>
            </View>
            {days.map((day, idx) => (
              <View key={idx} style={styles.dayBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.dayHeading}>Day {idx + 1}</Text>
                  {days.length > 1 ? (
                    <Pressable
                      onPress={() => setDays((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Text style={styles.removeDayText}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Day title (e.g. Arrival & Darshan)"
                  placeholderTextColor={colors.muted}
                  value={day.title}
                  onChangeText={(text) => updateDay(idx, { title: text })}
                />
                <TextInput
                  style={[styles.input, { minHeight: 68 }]}
                  placeholder="Activities, darshan timings, travel notes"
                  placeholderTextColor={colors.muted}
                  value={day.details}
                  onChangeText={(text) => updateDay(idx, { details: text })}
                  multiline
                />
              </View>
            ))}
          </Card>

          <Field label="Accommodation" value={stay} onChangeText={setStay} />
          <Field label="Transportation" value={transport} onChangeText={setTransport} />
          <Field label="Food" value={food} onChangeText={setFood} />
          <Field label="Included" value={included} onChangeText={setIncluded} multiline />
          <Field label="Excluded" value={excluded} onChangeText={setExcluded} multiline />
          <Field label="Cancellation policy" value={terms} onChangeText={setTerms} multiline />
          <Field
            label="UPI ID override (optional — uses account UPI by default)"
            value={upi}
            onChangeText={setUpi}
            autoCapitalize="none"
          />

          {cover ? (
            <Card>
              <Text style={styles.fieldLabel}>Cover preview</Text>
              <StorageImage
                path={cover}
                style={styles.coverPreview}
                contentFit="cover"
                fallback={<Muted>Stored cover image could not be loaded. Re-upload below.</Muted>}
              />
            </Card>
          ) : null}
          {qrPath ? (
            <Card>
              <Text style={styles.fieldLabel}>Payment QR preview</Text>
              <StorageImage
                path={qrPath}
                style={styles.qrPreview}
                contentFit="contain"
                fallback={<Muted>Stored QR image could not be loaded. Re-upload below.</Muted>}
              />
            </Card>
          ) : null}

          <Button label="Save draft" busy={busy} onPress={() => void save()} />
          <Button label="Upload cover image" tone="ghost" busy={busy} onPress={() => void pick("cover")} />
          <Button label="Upload Yatra QR override (optional)" tone="ghost" busy={busy} onPress={() => void pick("qr")} />
          {yatraId ? (
            <Button
              label="Preview public page"
              tone="ghost"
              onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: yatraId } })}
            />
          ) : null}
          <Button label="Publish" busy={busy} onPress={() => void publish()} />
        </>
      )}

      {statusMessage ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{statusMessage}</Text>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  fieldLabel: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  addDayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.purpleSoft,
  },
  addDayText: { fontSize: 12, fontWeight: "700", color: colors.purpleDark },
  dayBox: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  dayHeading: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  removeDayText: { fontSize: 12, fontWeight: "600", color: colors.danger },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.ink,
  },
  coverPreview: { width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.purpleSoft },
  qrPreview: { width: "100%", height: 180, borderRadius: 12, backgroundColor: colors.bgSoft },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
