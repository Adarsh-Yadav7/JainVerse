import { supabase } from "@/src/lib/supabase";

export async function registerPushToken(userId: string) {
  try {
    const Notifications = await import("expo-notifications");
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;
    const token = await Notifications.getExpoPushTokenAsync();
    if (!token.data) return;
    await supabase.from("device_tokens").upsert(
      { user_id: userId, token: token.data, platform: "expo" },
      { onConflict: "token" },
    );
  } catch {
    // Expo Go and missing Firebase/EAS config still leave in-app notifications working.
  }
}
