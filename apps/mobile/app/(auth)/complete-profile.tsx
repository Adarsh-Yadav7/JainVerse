import {
  ageYears,
  ddmmyyyyToIso,
  formatDateDigitsInput,
  isoToDdmmyyyy,
  OCCUPATION_CATEGORIES,
  type OccupationCategory,
} from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router } from "expo-router";
import { AlertCircle } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { JainVerseMark } from "@/src/components/JainVerseMark";
import { TravellerProfileFields, type CityOption } from "@/src/components/TravellerProfileFields";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

function splitFullName(fullName: string | null | undefined): { first: string; last: string } {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) return { first: "", last: "" };
  const idx = trimmed.indexOf(" ");
  if (idx === -1) return { first: trimmed, last: "" };
  return { first: trimmed.slice(0, idx).trim(), last: trimmed.slice(idx + 1).trim() };
}

export default function CompleteProfileScreen() {
  const { profile, legalStatus, refresh } = useSession();
  if (profile?.role === "traveller" && legalStatus?.onboarding_required) {
    return <Redirect href="/user/legal-consent" />;
  }
  const insets = useSafeAreaInsets();
  const initialName = splitFullName(profile?.fullName);
  const [firstName, setFirstName] = useState(initialName.first);
  const [lastName, setLastName] = useState(initialName.last);
  const [email, setEmail] = useState(profile?.email ?? "");
  const [dob, setDob] = useState(
    profile?.dateOfBirth ? isoToDdmmyyyy(profile.dateOfBirth) : "",
  );
  const [cityId, setCityId] = useState<string | null>(profile?.homeCityId ?? null);
  const [isOtherCity, setIsOtherCity] = useState(false);
  const [customCityName, setCustomCityName] = useState("");
  const [photo, setPhoto] = useState<string | null>(profile?.photoPath ?? null);
  const [occupationCategory, setOccupationCategory] = useState<OccupationCategory | null>(
    (profile?.occupationCategory as OccupationCategory | null) ?? null,
  );
  const [occupationDetail, setOccupationDetail] = useState(profile?.occupationDetail ?? "");
  const [cities, setCities] = useState<CityOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from("cities")
      .select("id, name")
      .eq("is_active", true)
      .order("name")
      .then(({ data }) => {
        setCities((data ?? []) as CityOption[]);
      });
  }, []);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (!firstName.trim()) throw new Error("First name is required.");
      if (!lastName.trim()) throw new Error("Last name is required.");
      const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
      const isoDob = ddmmyyyyToIso(dob);
      if (!isoDob) throw new Error("Use a valid date of birth in DD-MM-YYYY format.");
      let effectiveCityId = cityId;
      if (isOtherCity) {
        const trimmedCity = customCityName.trim();
        if (trimmedCity.length < 2) {
          throw new Error("Please enter your home city name.");
        }
        effectiveCityId = await rpc<string>("resolve_user_home_city", {
          p_city_name: trimmedCity,
        });
      }
      if (!effectiveCityId) throw new Error("Please select your home city.");
      if (!occupationCategory) throw new Error("Please select your occupation category.");
      const catMeta = OCCUPATION_CATEGORIES.find((c) => c.key === occupationCategory);
      if (catMeta?.requiresDetail && !occupationDetail.trim()) {
        throw new Error("Please enter your occupation details.");
      }

      await rpc("complete_user_profile", {
        p_full_name: fullName,
        p_dob: isoDob,
        p_email: email.trim(),
        p_home_city_id: effectiveCityId,
        p_photo_path: photo || null,
        p_emergency_name: null,
        p_emergency_phone: null,
        p_occupation_category: occupationCategory,
        p_occupation_detail: occupationCategory === "prefer_not_to_say" ? null : occupationDetail.trim(),
      });
      await refresh();
      router.replace("/user/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  const isoForAge = ddmmyyyyToIso(dob);
  const age = isoForAge ? ageYears(isoForAge) : null;

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={s.scroll}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 28 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={s.header}
          >
            <View style={s.headerTopRow}>
              <JainVerseMark size={20} />
              <Text style={s.title}>Complete your profile</Text>
            </View>
            <Text style={s.subtitle} numberOfLines={2}>
              Required before expressing interest in a Trip. Organisers only see calculated age.
            </Text>
          </LinearGradient>

          <View style={s.body}>
            <View style={s.card}>
              <View style={s.nameRow}>
                <View style={[s.field, { flex: 1 }]}>
                  <Text style={s.label}>First name *</Text>
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="First name"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    style={s.input}
                  />
                </View>
                <View style={[s.field, { flex: 1 }]}>
                  <Text style={s.label}>Last name *</Text>
                  <TextInput
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Last name"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    style={s.input}
                  />
                </View>
              </View>

              <View style={s.field}>
                <Text style={s.label}>Email (optional)</Text>
                <TextInput
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@example.com"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  style={s.input}
                />
              </View>

              <View style={s.field}>
                <Text style={s.label}>Date of birth *</Text>
                <TextInput
                  placeholder="DD-MM-YYYY"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  keyboardType="number-pad"
                  maxLength={10}
                  value={dob}
                  onChangeText={(text) => setDob(formatDateDigitsInput(text))}
                  style={s.input}
                />
                {age != null ? <Text style={s.ageHint}>Calculated age: {age} years</Text> : null}
              </View>
            </View>

            <View style={s.card}>
              <TravellerProfileFields
                userId={profile?.userId}
                cities={cities}
                cityId={cityId}
                onChangeCity={(id) => {
                  setCityId(id);
                  setIsOtherCity(false);
                  setCustomCityName("");
                }}
                isOtherCity={isOtherCity}
                onSelectOtherCity={() => {
                  setIsOtherCity(true);
                  setCityId(null);
                }}
                customCityName={customCityName}
                onChangeCustomCityName={setCustomCityName}
                photoPath={photo}
                onChangePhoto={setPhoto}
                occupationCategory={occupationCategory}
                onChangeOccupationCategory={setOccupationCategory}
                occupationDetail={occupationDetail}
                onChangeOccupationDetail={setOccupationDetail}
                onError={setError}
              />
            </View>

            {error ? (
              <View style={s.errorBox}>
                <AlertCircle size={15} strokeWidth={2} color="#B42318" />
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void save()}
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
                <Text style={s.primaryBtnText}>Save profile</Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => router.replace("/user/home")}
              style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={s.secondaryBtnText}>Explore Trips first</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F2FC" },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 4,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 16.5,
    lineHeight: 22,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 15.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 16,
    gap: 9,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 12,
    gap: 9,
  },
  field: { gap: 4 },
  nameRow: { flexDirection: "row", gap: 8 },
  label: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: "#FAF9FD",
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  ageHint: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "#FEF3F2",
    borderRadius: 10,
    padding: 9,
    borderWidth: 1,
    borderColor: "#FECDCA",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11.5,
    color: "#B42318",
  },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    color: homeTheme.colors.WHITE,
  },
  secondaryBtn: {
    height: 38,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
