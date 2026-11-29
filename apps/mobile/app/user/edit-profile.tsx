import { router } from "expo-router";
import { useEffect, useState } from "react";
import { OCCUPATION_CATEGORIES, type OccupationCategory } from "@jain-yatra/shared";
import { TravellerProfileFields, type CityOption } from "@/src/components/TravellerProfileFields";
import { Button, ErrorText, Field, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export default function EditProfileScreen() {
  const { profile, refresh } = useSession();
  const [name, setName] = useState(profile?.fullName ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [dob, setDob] = useState(profile?.dateOfBirth ?? "");
  const [cityId, setCityId] = useState<string | null>(profile?.homeCityId ?? null);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [cities, setCities] = useState<CityOption[]>([]);
  const [photo, setPhoto] = useState<string | null>(profile?.photoPath ?? null);
  const [occupationCategory, setOccupationCategory] = useState<OccupationCategory | null>(
    (profile?.occupationCategory as OccupationCategory | null) ?? null,
  );
  const [occupationDetail, setOccupationDetail] = useState(profile?.occupationDetail ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from("cities")
      .select("id, name")
      .eq("is_active", true)
      .order("name")
      .then(({ data }) => setCities((data ?? []) as CityOption[]));
    if (!profile) return;
    void supabase
      .from("user_profiles")
      .select("emergency_contact_name, emergency_contact_phone, occupation_category, occupation_detail")
      .eq("user_id", profile.userId)
      .maybeSingle()
      .then(({ data }) => {
        setEmergencyName((data?.emergency_contact_name as string | null) ?? "");
        setEmergencyPhone((data?.emergency_contact_phone as string | null) ?? "");
        if (data?.occupation_category) {
          setOccupationCategory(data.occupation_category as OccupationCategory);
        }
        if (data?.occupation_detail) {
          setOccupationDetail(data.occupation_detail as string);
        }
      });
  }, [profile]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (!name.trim()) throw new Error("Full name is required.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) throw new Error("Use a date of birth like 1998-04-12.");
      if (!cityId) throw new Error("Please select your home city.");
      if (!photo) throw new Error("Profile photo is required.");
      if (!occupationCategory) throw new Error("Please select your occupation category.");
      const catMeta = OCCUPATION_CATEGORIES.find((c) => c.key === occupationCategory);
      if (catMeta?.requiresDetail && !occupationDetail.trim()) {
        throw new Error("Please enter your occupation details.");
      }

      await rpc("complete_user_profile", {
        p_full_name: name.trim(),
        p_dob: dob.trim(),
        p_email: email.trim(),
        p_home_city_id: cityId,
        p_photo_path: photo,
        p_emergency_name: emergencyName.trim(),
        p_emergency_phone: emergencyPhone.trim(),
        p_occupation_category: occupationCategory,
        p_occupation_detail: occupationCategory === "prefer_not_to_say" ? null : occupationDetail.trim(),
      });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>Edit profile</Title>
      <Field label="Full name *" value={name} onChangeText={setName} />
      <Field label="Email (optional)" value={email} onChangeText={setEmail} autoCapitalize="none" />
      <Field label="Date of birth *" placeholder="YYYY-MM-DD" value={dob} onChangeText={setDob} />
      <Field label="Emergency contact name" value={emergencyName} onChangeText={setEmergencyName} />
      <Field label="Emergency contact phone" value={emergencyPhone} onChangeText={setEmergencyPhone} />
      <TravellerProfileFields
        userId={profile?.userId}
        cities={cities}
        cityId={cityId}
        onChangeCity={setCityId}
        photoPath={photo}
        onChangePhoto={setPhoto}
        occupationCategory={occupationCategory}
        onChangeOccupationCategory={setOccupationCategory}
        occupationDetail={occupationDetail}
        onChangeOccupationDetail={setOccupationDetail}
        onError={setError}
      />
      <Button label="Save" busy={busy} onPress={() => void save()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
