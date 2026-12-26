import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Camera } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { OCCUPATION_CATEGORIES, type OccupationCategory } from "@jain-yatra/shared";
import { mediaUrl } from "@/src/lib/env";
import { prepareImageForUpload, uploadImage } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

export type CityOption = { id: string; name: string };

type Props = {
  userId: string | undefined;
  cities: CityOption[];
  cityId: string | null;
  onChangeCity: (id: string) => void;
  isOtherCity: boolean;
  onSelectOtherCity: () => void;
  customCityName: string;
  onChangeCustomCityName: (text: string) => void;
  photoPath: string | null;
  onChangePhoto: (path: string) => void;
  occupationCategory: OccupationCategory | null;
  onChangeOccupationCategory: (key: OccupationCategory) => void;
  occupationDetail: string;
  onChangeOccupationDetail: (text: string) => void;
  onError: (msg: string | null) => void;
};

/**
 * Shared profile photo, home city, and structured occupation inputs for
 * traveller profile completion and editing.
 */
export function TravellerProfileFields({
  userId,
  cities,
  cityId,
  onChangeCity,
  isOtherCity,
  onSelectOtherCity,
  customCityName,
  onChangeCustomCityName,
  photoPath,
  onChangePhoto,
  occupationCategory,
  onChangeOccupationCategory,
  occupationDetail,
  onChangeOccupationDetail,
  onError,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const selectedCategory = OCCUPATION_CATEGORIES.find((c) => c.key === occupationCategory) ?? null;
  const previewUrl = mediaUrl(photoPath);

  async function pickPhoto() {
    if (!userId) return;
    onError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    setUploading(true);
    try {
      const asset = picked.assets[0];
      const prepared = await prepareImageForUpload(asset, "avatar");
      const path = `profiles/${userId}/${Date.now()}.${prepared.ext}`;
      await uploadImage("yatra-media", path, prepared.uri, {
        base64: prepared.base64,
        skipCompression: true,
      });
      onChangePhoto(path);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not upload profile photo.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.photoRow}>
        {previewUrl ? (
          <Image source={{ uri: previewUrl }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Camera size={22} strokeWidth={1.9} color={homeTheme.colors.PRIMARY_PURPLE} />
          </View>
        )}
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.label}>Profile photo (optional)</Text>
          <Pressable
            onPress={() => void pickPhoto()}
            disabled={uploading}
            style={({ pressed }) => [
              styles.uploadBtn,
              uploading && { opacity: 0.65 },
              pressed && !uploading && { opacity: 0.85 },
            ]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
            ) : (
              <Text style={styles.uploadBtnText}>
                {photoPath ? "Change photo" : "Upload photo"}
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Home city *</Text>
        <View style={styles.chipWrap}>
          {cities.map((city) => {
            const active = !isOtherCity && cityId === city.id;
            return (
              <Pressable
                key={city.id}
                onPress={() => onChangeCity(city.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{city.name}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={onSelectOtherCity}
            style={[styles.chip, isOtherCity && styles.chipActive]}
          >
            <Text style={[styles.chipText, isOtherCity && styles.chipTextActive]}>Other</Text>
          </Pressable>
        </View>
        {isOtherCity ? (
          <TextInput
            placeholder="Enter your city name"
            placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
            value={customCityName}
            onChangeText={onChangeCustomCityName}
            autoCapitalize="words"
            style={styles.input}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Occupation *</Text>
        <View style={styles.chipWrap}>
          {OCCUPATION_CATEGORIES.map((item) => {
            const active = occupationCategory === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  onChangeOccupationCategory(item.key);
                  if (item.key === "prefer_not_to_say") onChangeOccupationDetail("");
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {selectedCategory && selectedCategory.key !== "prefer_not_to_say" ? (
        <View style={styles.section}>
          <Text style={styles.label}>
            {selectedCategory.requiresDetail ? "Occupation details *" : "Occupation details (optional)"}
          </Text>
          <TextInput
            placeholder={selectedCategory.prompt}
            placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
            value={occupationDetail}
            onChangeText={onChangeOccupationDetail}
            style={styles.input}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  avatarPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "#DECFF6",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  avatarPlaceholderText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 9.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  label: {
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.PRIMARY_TEXT,
    fontSize: 12,
  },
  hint: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    lineHeight: 14.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  uploadBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    minWidth: 98,
    alignItems: "center",
  },
  uploadBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  section: { gap: 6 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: {
    fontFamily: homeTheme.fonts.semibold,
    color: homeTheme.colors.DEEP_PURPLE,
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
});
