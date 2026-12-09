import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { OCCUPATION_CATEGORIES, type OccupationCategory } from "@jain-yatra/shared";
import { Button, Field, Muted } from "@/src/components/ui";
import { mediaUrl } from "@/src/lib/env";
import { prepareImageForUpload, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

export type CityOption = { id: string; name: string };

type Props = {
  userId: string | undefined;
  cities: CityOption[];
  cityId: string | null;
  onChangeCity: (id: string) => void;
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
            <Text style={styles.avatarPlaceholderText}>Photo{"\n"}Required</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.label}>Profile photo *</Text>
          <Muted>Required so fellow group travellers and organisers can identify you.</Muted>
          <Button
            label={photoPath ? "Change photo" : "Upload photo"}
            tone="ghost"
            busy={uploading}
            onPress={() => void pickPhoto()}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Home city *</Text>
        <View style={styles.chipWrap}>
          {cities.map((city) => {
            const active = cityId === city.id;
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
        </View>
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
        <Field
          label={selectedCategory.requiresDetail ? "Occupation details *" : "Occupation details (optional)"}
          placeholder={selectedCategory.prompt}
          value={occupationDetail}
          onChangeText={onChangeOccupationDetail}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  avatarPlaceholder: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.purpleSoft,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarPlaceholderText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.purpleDark,
    textAlign: "center",
  },
  section: { gap: 8 },
  label: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  chipActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  chipText: { fontSize: 13, color: colors.ink, fontWeight: "500" },
  chipTextActive: { color: colors.purpleDark, fontWeight: "700" },
});
