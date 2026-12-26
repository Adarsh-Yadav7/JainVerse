import {
  ddmmyyyyToIso,
  formatDateDigitsInput,
  formatReadableDdmmyyyy,
  isoToDdmmyyyy,
  OCCUPATION_CATEGORIES,
  type OccupationCategory,
} from "@jain-yatra/shared";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Mail,
  MapPin,
  Search,
  UserRound,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import { initialsForName } from "@/src/features/chat/chatHelpers";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { prepareImageForUpload, rpc, uploadImage } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type CityOption = { id: string; name: string };

function CityPickerModal({
  visible,
  options,
  selectedId,
  isOtherSelected,
  onSelect,
  onSelectOther,
  onClose,
}: {
  visible: boolean;
  options: CityOption[];
  selectedId: string | null;
  isOtherSelected: boolean;
  onSelect: (id: string) => void;
  onSelectOther: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!visible) setQuery("");
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((c) => c.name.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={s.modalHandle} />
          <View style={s.modalHeader}>
            <View style={s.modalTitleRow}>
              <View style={s.modalIconBadge}>
                <MapPin size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <View>
                <Text style={s.modalTitle}>Select Home City</Text>
                <Text style={s.modalSub}>{options.length} active cities</Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={s.modalCloseBtn}>
              <X size={18} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            </Pressable>
          </View>

          <View style={s.modalSearchBox}>
            <Search size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search city..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              style={s.modalSearchInput}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={6}>
                <X size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            style={s.modalList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const active = selectedId === item.id;
              return (
                <Pressable
                  style={({ pressed }) => [
                    s.modalOption,
                    active && s.modalOptionActive,
                    pressed && { opacity: 0.8 },
                  ]}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                >
                  <Text style={[s.modalOptionText, active && s.modalOptionTextActive]}>
                    {item.name}
                  </Text>
                  {active ? (
                    <View style={s.modalCheckCircle}>
                      <Check size={13} strokeWidth={2.5} color={homeTheme.colors.WHITE} />
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={<Text style={s.modalEmpty}>No matching cities found</Text>}
            ListFooterComponent={
              <Pressable
                style={({ pressed }) => [
                  s.modalOption,
                  isOtherSelected && s.modalOptionActive,
                  pressed && { opacity: 0.8 },
                ]}
                onPress={() => {
                  onSelectOther();
                  onClose();
                }}
              >
                <Text style={[s.modalOptionText, isOtherSelected && s.modalOptionTextActive]}>
                  Other (type city name)
                </Text>
                {isOtherSelected ? (
                  <View style={s.modalCheckCircle}>
                    <Check size={13} strokeWidth={2.5} color={homeTheme.colors.WHITE} />
                  </View>
                ) : null}
              </Pressable>
            }
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function splitFullName(fullName: string | null | undefined): { first: string; last: string } {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) return { first: "", last: "" };
  const idx = trimmed.indexOf(" ");
  if (idx === -1) return { first: trimmed, last: "" };
  return { first: trimmed.slice(0, idx).trim(), last: trimmed.slice(idx + 1).trim() };
}

export default function EditProfileScreen() {
  const { profile, refresh, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const initialName = splitFullName(profile?.fullName);
  const [firstName, setFirstName] = useState(initialName.first);
  const [lastName, setLastName] = useState(initialName.last);
  const combinedName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [dob, setDob] = useState(() =>
    profile?.dateOfBirth ? isoToDdmmyyyy(profile.dateOfBirth) : "",
  );
  const [cityId, setCityId] = useState<string | null>(profile?.homeCityId ?? null);
  const [isOtherCity, setIsOtherCity] = useState(false);
  const [customCityName, setCustomCityName] = useState("");
  const [cities, setCities] = useState<CityOption[]>([]);
  const [photo, setPhoto] = useState<string | null>(profile?.photoPath ?? null);
  const [occupationCategory, setOccupationCategory] = useState<OccupationCategory | null>(
    (profile?.occupationCategory as OccupationCategory | null) ?? null,
  );
  const [occupationDetail, setOccupationDetail] = useState(profile?.occupationDetail ?? "");
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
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
      .select("occupation_category, occupation_detail")
      .eq("user_id", profile.userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.occupation_category) {
          setOccupationCategory(data.occupation_category as OccupationCategory);
        }
        if (data?.occupation_detail) {
          setOccupationDetail(data.occupation_detail as string);
        }
      });
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  async function pickPhoto() {
    if (!profile?.userId || uploadingPhoto) return;
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;

    setUploadingPhoto(true);
    try {
      const asset = picked.assets[0];
      const prepared = await prepareImageForUpload(asset, "avatar");
      const path = `profiles/${profile.userId}/${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
      setPhoto(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload profile photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (!firstName.trim()) throw new Error("First name is required.");
      if (!lastName.trim()) throw new Error("Last name is required.");
      const dobIso = ddmmyyyyToIso(dob.trim());
      if (!dobIso) {
        throw new Error("Enter a valid date of birth (DD-MM-YYYY).");
      }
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
        p_full_name: combinedName,
        p_dob: dobIso,
        p_email: email.trim(),
        p_home_city_id: effectiveCityId,
        p_photo_path: photo || null,
        p_emergency_name: "",
        p_emergency_phone: "",
        p_occupation_category: occupationCategory,
        p_occupation_detail: occupationCategory === "prefer_not_to_say" ? null : occupationDetail.trim(),
      });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  const previewUrl = mediaUrl(photo);
  const selectedCityName = useMemo(
    () => cities.find((c) => c.id === cityId)?.name ?? null,
    [cities, cityId],
  );
  const selectedCategory =
    OCCUPATION_CATEGORIES.find((c) => c.key === occupationCategory) ?? null;

  const dobReadable = dob.length === 10 ? formatReadableDdmmyyyy(dob) : null;
  const dobInvalid = dob.length === 10 && !dobReadable;

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomDockReserve = 76 + Math.max(insets.bottom, 12);

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.ScrollView
          style={s.scroll}
          contentContainerStyle={[s.scrollContent, { paddingBottom: bottomDockReserve + 20 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          {/* Lavender Header */}
          <LinearGradient
            colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[s.headerWrap, { paddingTop: navbarHeight + 6 }]}
          >
            <Text style={s.title}>Edit Profile</Text>
            <Text style={s.subtitle}>
              Keep your profile complete for smoother Trip approvals
            </Text>

            {/* Photo Upload Card */}
            <View style={s.photoCard}>
              <Pressable
                onPress={() => void pickPhoto()}
                disabled={uploadingPhoto}
                style={({ pressed }) => [s.avatarWrap, pressed && { opacity: 0.9 }]}
              >
                {previewUrl ? (
                  <Image source={{ uri: previewUrl }} style={s.avatar} contentFit="cover" />
                ) : (
                  <View style={s.avatarFallback}>
                    <Text style={s.avatarInitials}>
                      {initialsForName(combinedName || profile?.fullName || "Traveller")}
                    </Text>
                  </View>
                )}
                <View style={s.cameraBadge}>
                  {uploadingPhoto ? (
                    <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                  ) : (
                    <Camera size={13} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
                  )}
                </View>
              </Pressable>

              <View style={s.photoMetaCol}>
                <Text style={s.photoTitle}>Profile Photo (optional)</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={s.bodyContainer}>
            {/* Basic Details Card */}
            <View style={s.card}>
              <View style={s.cardTitleRow}>
                <UserRound size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.cardTitle}>Basic Information</Text>
              </View>

              <View style={s.nameRow}>
                <View style={[s.fieldBlock, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>First Name *</Text>
                  <View style={s.inputWrap}>
                    <UserRound size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <TextInput
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="First name"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      style={s.input}
                    />
                  </View>
                </View>

                <View style={[s.fieldBlock, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Last Name *</Text>
                  <View style={s.inputWrap}>
                    <UserRound size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <TextInput
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Last name"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      style={s.input}
                    />
                  </View>
                </View>
              </View>

              <View style={s.fieldBlock}>
                <Text style={s.fieldLabel}>Email (optional)</Text>
                <View style={s.inputWrap}>
                  <Mail size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    style={s.input}
                  />
                </View>
              </View>

              <View style={s.fieldBlock}>
                <Text style={s.fieldLabel}>Date of Birth *</Text>
                <View style={[s.inputWrap, dobInvalid && s.inputWrapInvalid]}>
                  <Calendar size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  <TextInput
                    value={dob}
                    onChangeText={(nextText) => setDob(formatDateDigitsInput(nextText, dob))}
                    placeholder="DD-MM-YYYY"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    keyboardType="number-pad"
                    maxLength={10}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={s.input}
                  />
                </View>
                {dobReadable ? (
                  <Text style={s.dobValidHint}>✓ {dobReadable}</Text>
                ) : dobInvalid ? (
                  <Text style={s.dobInvalidHint}>Enter a valid date (DD-MM-YYYY).</Text>
                ) : null}
              </View>

              <View style={s.fieldBlock}>
                <Text style={s.fieldLabel}>Home City *</Text>
                <Pressable
                  onPress={() => setCityPickerOpen(true)}
                  style={({ pressed }) => [
                    s.selectBtn,
                    cityId && s.selectBtnActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <MapPin
                    size={14}
                    strokeWidth={2}
                    color={
                      cityId ? homeTheme.colors.PRIMARY_PURPLE : homeTheme.colors.SECONDARY_TEXT
                    }
                  />
                  <Text style={[s.selectText, !selectedCityName && !isOtherCity && s.selectPlaceholder]}>
                    {isOtherCity ? "Other city" : selectedCityName ?? "Select home city"}
                  </Text>
                  <ChevronDown size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                </Pressable>
                {isOtherCity ? (
                  <View style={s.inputWrap}>
                    <MapPin size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <TextInput
                      value={customCityName}
                      onChangeText={setCustomCityName}
                      placeholder="Enter your city name"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      autoCapitalize="words"
                      style={s.input}
                    />
                  </View>
                ) : null}
              </View>
            </View>

            {/* Occupation Card */}
            <View style={s.card}>
              <View style={s.cardTitleRow}>
                <Briefcase size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                <Text style={s.cardTitle}>Occupation *</Text>
              </View>

              <View style={s.chipWrap}>
                {OCCUPATION_CATEGORIES.map((item) => {
                  const active = occupationCategory === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => {
                        setOccupationCategory(item.key);
                        if (item.key === "prefer_not_to_say") setOccupationDetail("");
                      }}
                      style={({ pressed }) => [
                        s.chip,
                        active && s.chipActive,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Text style={[s.chipText, active && s.chipTextActive]}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {selectedCategory && selectedCategory.key !== "prefer_not_to_say" ? (
                <View style={s.fieldBlock}>
                  <Text style={s.fieldLabel}>
                    {selectedCategory.requiresDetail
                      ? "Occupation Details *"
                      : "Occupation Details (optional)"}
                  </Text>
                  <View style={s.inputWrap}>
                    <TextInput
                      value={occupationDetail}
                      onChangeText={setOccupationDetail}
                      placeholder={selectedCategory.prompt}
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      style={s.input}
                    />
                  </View>
                </View>
              ) : null}
            </View>

            {error ? (
              <View style={s.errorBanner}>
                <AlertCircle size={15} strokeWidth={2.2} color="#B42318" />
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      {/* Fixed Shared Navbar */}
      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />

      {/* Sticky Save Action Bar */}
      <View style={[s.bottomDock, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable
          onPress={() => router.back()}
          disabled={busy}
          style={({ pressed }) => [s.cancelBtn, pressed && { opacity: 0.8 }]}
        >
          <Text style={s.cancelBtnText}>Cancel</Text>
        </Pressable>

        <Pressable
          onPress={() => void save()}
          disabled={busy || uploadingPhoto}
          style={({ pressed }) => [
            s.saveBtn,
            (busy || uploadingPhoto) && { opacity: 0.65 },
            pressed && !busy && { opacity: 0.9 },
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
          ) : (
            <Text style={s.saveBtnText}>Save Changes</Text>
          )}
        </Pressable>
      </View>

      <CityPickerModal
        visible={cityPickerOpen}
        options={cities}
        selectedId={cityId}
        isOtherSelected={isOtherCity}
        onSelect={(id) => {
          setCityId(id);
          setIsOtherCity(false);
          setCustomCityName("");
        }}
        onSelectOther={() => {
          setIsOtherCity(true);
          setCityId(null);
        }}
        onClose={() => setCityPickerOpen(false)}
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

  photoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  avatarWrap: {
    position: "relative",
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 22,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderWidth: 2,
    borderColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  photoMetaCol: {
    flex: 1,
    gap: 4,
  },
  photoTitle: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  photoHint: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  photoBtn: {
    alignSelf: "flex-start",
    marginTop: 2,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  photoBtnText: {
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
  privateHint: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: -4,
  },

  fieldBlock: {
    gap: 4,
  },
  nameRow: {
    flexDirection: "row",
    gap: 10,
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
  inputWrapInvalid: {
    borderColor: "#B42318",
  },
  dobValidHint: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  dobInvalidHint: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 8,
  },
  selectBtn: {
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
  selectBtnActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.35)",
  },
  selectText: {
    flex: 1,
    fontSize: 13,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  selectPlaceholder: {
    color: homeTheme.colors.SECONDARY_TEXT,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
  },

  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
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
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },

  bottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: homeTheme.colors.WHITE,
    borderTopWidth: 1,
    borderTopColor: homeTheme.colors.BORDER,
    paddingHorizontal: 18,
    paddingTop: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  cancelBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  saveBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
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

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.38)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "76%",
    gap: 10,
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSearchBox: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 11,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 7,
  },
  modalList: {
    maxHeight: 340,
  },
  modalOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  modalOptionActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  modalOptionText: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalOptionTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  modalCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  modalEmpty: {
    textAlign: "center",
    color: homeTheme.colors.SECONDARY_TEXT,
    fontFamily: homeTheme.fonts.regular,
    paddingVertical: 22,
    fontSize: 12,
  },
});
