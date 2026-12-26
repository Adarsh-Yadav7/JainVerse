import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  useFonts,
} from "@expo-google-fonts/poppins";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BrandSplash } from "@/src/features/launch/BrandSplash";
import { SessionProvider, useSession } from "@/src/features/auth/SessionProvider";
import { hasSupabaseKey } from "@/src/lib/env";
import { resolvePushTapRoute, subscribeToPushTaps } from "@/src/services/push";
import { homeTheme } from "@/src/theme";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  if (!hasSupabaseKey) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND, padding: 24, justifyContent: "center", gap: 12 }}>
          <Text style={{ fontFamily: homeTheme.fonts.bold, fontSize: 24, fontWeight: "700", color: homeTheme.colors.DEEP_PURPLE }}>Connect Supabase</Text>
          <Text style={{ fontFamily: homeTheme.fonts.regular, color: homeTheme.colors.SECONDARY_TEXT, lineHeight: 21 }}>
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
        <PushNotificationListener />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: homeTheme.colors.SOFT_BACKGROUND } }} />
        <LaunchSplash />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function PushNotificationListener() {
  const { profile } = useSession();

  useEffect(() => {
    if (!profile) return;
    return subscribeToPushTaps(({ title, body, data }) => {
      const target = resolvePushTapRoute({ title, body, data, role: profile.role });
      if (!target) return;
      router.push(target as never);
    });
  }, [profile?.userId, profile?.role]);

  return null;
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
