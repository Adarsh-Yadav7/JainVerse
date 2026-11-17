import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { mediaUrl } from "@/src/lib/env";
import { colors } from "@/src/theme";

export type YatraCardData = {
  id: string;
  name: string;
  destination_name: string;
  starting_city_name: string;
  departure_date: string;
  return_date: string;
  package_price: number | string;
  organiser_name: string;
  organiser_rating: number | string | null;
  confirmed_count: number;
  total_seats: number;
  seats_remaining: number;
  cover_path: string | null;
  verification_status?: string;
};

export function YatraCard({ item, onPress }: { item: YatraCardData; onPress: () => void }) {
  const cover = mediaUrl(item.cover_path);
  return (
    <Pressable onPress={onPress} style={styles.card}>
      {cover ? <Image source={{ uri: cover }} style={styles.image} /> : <View style={styles.imageFallback}><Text style={styles.fallbackText}>Yatra</Text></View>}
      <View style={styles.body}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.meta}>{item.starting_city_name} → {item.destination_name}</Text>
        <Text style={styles.meta}>{item.departure_date} to {item.return_date}</Text>
        <Text style={styles.price}>₹{Number(item.package_price).toLocaleString("en-IN")}</Text>
        <Text style={styles.meta}>{item.organiser_name} · {Number(item.organiser_rating ?? 0).toFixed(1)}★ {item.verification_status === "verified" ? "· Verified" : ""}</Text>
        <Text style={styles.seats}>{item.confirmed_count}/{item.total_seats} confirmed · {item.seats_remaining} seats left</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: colors.line },
  image: { height: 140, width: "100%" },
  imageFallback: { height: 92, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  fallbackText: { color: colors.white, fontWeight: "700" },
  body: { padding: 12, gap: 3 },
  name: { fontSize: 18, fontWeight: "700", color: colors.ink },
  meta: { color: colors.muted },
  price: { color: colors.saffron, fontWeight: "700", fontSize: 16 },
  seats: { color: colors.purple, fontWeight: "600" },
});
