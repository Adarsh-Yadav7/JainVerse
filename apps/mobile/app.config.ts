import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ExpoConfig } from "expo/config";

function loadEnvFile(envPath: string): void {
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(resolve(__dirname, ".env"));
loadEnvFile(resolve(__dirname, "../../.env"));

const config: ExpoConfig = {
  name: "JainVerse",
  slug: "jain-yatra",
  owner: "aadishsanghvi",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "jainyatra",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#FFFFFF",
  splash: {
    image: "./assets/brand-mark.png",
    resizeMode: "contain",
    backgroundColor: "#FFFEFB",
  },
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
    firebaseEnabled: process.env.EXPO_PUBLIC_FIREBASE_ENABLED ?? "",
    firebaseApiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
    firebaseProjectId:
      process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? process.env.FIREBASE_PROJECT_ID ?? "",
    firebaseAuthDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    testOtpPhones: process.env.EXPO_PUBLIC_TEST_OTP_PHONES ?? "",
    eas: {
      projectId: "ab59cd9e-e447-47ee-bb2b-56a4bb00561e",
    },
  },
  ios: {
    bundleIdentifier: "com.jainyatra.app",
    buildNumber: "3",
    supportsTablet: true,
    icon: "./assets/icon.png",
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSPhotoLibraryUsageDescription:
        "JainVerse accesses your photo library so you can upload profile photos, Trip cover images, payment proofs, and group chat pictures.",
    },
  },
  android: {
    package: "com.jainyatra.app",
    versionCode: 4,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#4E15A0",
    },
  },
  plugins: [
    "expo-router",
    "expo-notifications",
    "expo-image",
    [
      "expo-image-picker",
      {
        photosPermission:
          "JainVerse accesses your photo library so you can upload profile photos, Trip cover images, payment proofs, and group chat pictures.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    "expo-status-bar",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#FFFEFB",
        image: "./assets/brand-mark.png",
        imageWidth: 180,
      },
    ],
  ],
  experiments: { typedRoutes: false },
};

export default config;
