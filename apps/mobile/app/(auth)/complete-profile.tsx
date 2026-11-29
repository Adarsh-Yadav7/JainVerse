import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ageYears, OCCUPATION_CATEGORIES, type OccupationCategory } from "@jain-yatra/shared";
import { TravellerProfileFields, type CityOption } from "@/src/components/TravellerProfileFields";
import { Button, ErrorText, Field, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export default function CompleteProfileScreen() {
  const { profile, refresh } = useSession();
  const [name, setName] = useState(profile?.fullName ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [dob, setDob] = useState(profile?.dateOfBirth ?? "");
  const [cityId, setCityId] = useState<string | null>(profile?.homeCityId ?? null);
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
      if (!name.trim()) throw new Error("Full name is required.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) throw new Error("Use a date of birth like 1998-04-12.");
      if (!cityId) throw new Error("Please select your home city.");
      if (!photo) throw new Error("Please upload a profile photo to complete your profile.");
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

  const age = ageYears(dob);

  return (
    <Screen>
      <Title>Complete your profile</Title>
      <Muted>
        Required before expressing interest in a Yatra. Organisers see calculated age, not your full date of birth.
      </Muted>
      <Field label="Full name *" value={name} onChangeText={setName} />
      <Field label="Email (optional)" autoCapitalize="none" value={email} onChangeText={setEmail} />
      <Field label="Date of birth *" placeholder="YYYY-MM-DD" value={dob} onChangeText={setDob} />
      {age != null ? <Muted>Current age: {age}</Muted> : null}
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
      <Button label="Save profile" busy={busy} onPress={() => void save()} />
      <Button label="Explore Yatras first" tone="ghost" onPress={() => router.replace("/user/home")} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
