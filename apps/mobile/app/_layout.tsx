import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  useFonts,
} from "@expo-google-fonts/poppins";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BrandSplash } from "@/src/features/launch/BrandSplash";
import { SessionProvider } from "@/src/features/auth/SessionProvider";
import { hasSupabaseKey } from "@/src/lib/env";
import { colors } from "@/src/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!hasSupabaseKey) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: "center", gap: 12 }}>
          <Text style={{ fontSize: 28, fontWeight: "700", color: colors.ink }}>Connect Supabase</Text>
          <Text style={{ color: colors.muted, lineHeight: 22 }}>
            Add EXPO_PUBLIC_SUPABASE_ANON_KEY to the repo root .env, then restart Expo. The project URL is already set.
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
        <LaunchSplash />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function LaunchSplash() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <BrandSplash
      onFinish={() => {
        setVisible(false);
      }}
    />
  );
}
