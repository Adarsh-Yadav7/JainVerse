import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const ROOT = resolve(import.meta.dirname, "..");

test("iOS app icon is 1024x1024 opaque RGB PNG without alpha transparency", () => {
  const icon = readFileSync(resolve(ROOT, "apps/mobile/assets/icon.png"));
  // PNG signature + IHDR chunk starts at byte 8 (length=13, type='IHDR', data at 16..28)
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(icon.subarray(12, 16).toString("ascii"), "IHDR");
  const width = icon.readUInt32BE(16);
  const height = icon.readUInt32BE(20);
  const bitDepth = icon.readUInt8(24);
  const colorType = icon.readUInt8(25);
  assert.equal(width, 1024);
  assert.equal(height, 1024);
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 2, "PNG colorType 2 is truecolor RGB with no alpha channel");
});

test("app.config.ts includes iOS buildNumber, export compliance, and photo library permission", () => {
  const configSrc = readFileSync(resolve(ROOT, "apps/mobile/app.config.ts"), "utf8");
  assert.match(configSrc, /bundleIdentifier:\s*"com\.jainyatra\.app"/);
  assert.match(configSrc, /buildNumber:\s*"[1-9]\d*"/);
  assert.match(configSrc, /versionCode:\s*[2-9]\d*/);
  assert.match(configSrc, /ITSAppUsesNonExemptEncryption:\s*false/);
  assert.match(configSrc, /NSPhotoLibraryUsageDescription:/);
  assert.match(configSrc, /"expo-image-picker"/);
  assert.match(configSrc, /cameraPermission:\s*false/);
});

test("apps/mobile/package.json includes all native UI packages for autolinking", () => {
  const mobilePkg = JSON.parse(readFileSync(resolve(ROOT, "apps/mobile/package.json"), "utf8"));
  for (const dep of [
    "react-native-svg",
    "lucide-react-native",
    "@expo-google-fonts/poppins",
    "expo-file-system",
    "expo-font",
    "react-native-webview",
  ]) {
    assert.ok(mobilePkg.dependencies[dep], `${dep} must be in apps/mobile/package.json`);
  }
  const layoutSrc = readFileSync(resolve(ROOT, "apps/mobile/app/_layout.tsx"), "utf8");
  assert.match(layoutSrc, /export\s*\{\s*ErrorBoundary\s*\}\s*from\s*"expo-router"/);
});

test("in-app account deletion UI and Supabase delete-account Edge Function are wired", () => {
  const edgeSrc = readFileSync(resolve(ROOT, "supabase/functions/delete-account/index.ts"), "utf8");
  assert.match(edgeSrc, /createUserClient\(authHeader\)/);
  assert.match(edgeSrc, /userClient\.auth\.getUser\(\)/);
  assert.match(edgeSrc, /profile\.role === "admin"/);
  assert.match(edgeSrc, /admin\.auth\.admin\.deleteUser\(userId\)/);
  assert.match(edgeSrc, /admin\.auth\.admin\.updateUserById\(userId/);
  assert.match(edgeSrc, /release_deleted_auth_phone/);

  const modalSrc = readFileSync(resolve(ROOT, "apps/mobile/src/components/DeleteAccountModal.tsx"), "utf8");
  assert.match(modalSrc, /invoke<.*>\("delete-account",\s*\{\s*confirm:\s*true\s*\}\)/);

  const userProfileSrc = readFileSync(resolve(ROOT, "apps/mobile/app/user/(tabs)/profile.tsx"), "utf8");
  assert.match(userProfileSrc, /DeleteAccountModal/);
  assert.match(userProfileSrc, /Delete Account/);

  const orgProfileSrc = readFileSync(resolve(ROOT, "apps/mobile/app/organiser/(tabs)/profile.tsx"), "utf8");
  assert.match(orgProfileSrc, /DeleteAccountModal/);
  assert.match(orgProfileSrc, /Delete Account/);

  const deletionPageSrc = readFileSync(resolve(ROOT, "supabase/functions/account-deletion/index.ts"), "utf8");
  assert.match(deletionPageSrc, /Profile.*Delete Account/i);
});
