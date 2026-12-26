import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { buildFirebaseRecaptchaHtml } from "@/src/features/auth/firebasePhoneAuth";
import { colors } from "@/src/theme";

type Props = {
  visible: boolean;
  siteKey: string | null;
  authDomain: string;
  onVerify: (recaptchaToken: string) => void;
  onCancel: () => void;
  onError: (message: string) => void;
};

type RecaptchaBridgeMessage =
  | { type: "ready" }
  | { type: "verify"; token?: string }
  | { type: "expired" }
  | { type: "error"; message?: string };

/**
 * Expo Go-compatible WebView reCAPTCHA modal rendered on the Firebase project's
 * authorized authDomain so Firebase Phone Auth can verify the device before sending SMS.
 */
export function FirebaseRecaptchaModal({
  visible,
  siteKey,
  authDomain,
  onVerify,
  onCancel,
  onError,
}: Props) {
  const [widgetLoading, setWidgetLoading] = useState(true);
  const { height: windowHeight } = useWindowDimensions();
  const webHeight = Math.min(Math.max(Math.round(windowHeight * 0.7), 460), 600);

  const html = useMemo(
    () => (siteKey ? buildFirebaseRecaptchaHtml(siteKey) : ""),
    [siteKey],
  );

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as RecaptchaBridgeMessage;
      if (payload.type === "ready") {
        setWidgetLoading(false);
        return;
      }
      if (payload.type === "verify" && payload.token) {
        onVerify(payload.token);
        return;
      }
      if (payload.type === "expired") {
        onError("Security verification expired. Please try again.");
        return;
      }
      if (payload.type === "error") {
        onError(payload.message ?? "Security check could not complete.");
      }
    } catch {
      onError("Unexpected security check response.");
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.header}>
            <View style={s.headerCopy}>
              <Text style={s.title}>Security Verification</Text>
              <Text style={s.subtitle}>
                Complete the check below to send your SMS verification code.
              </Text>
            </View>
            <Pressable
              onPress={onCancel}
              style={s.closeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cancel security verification"
            >
              <Text style={s.closeText}>Cancel</Text>
            </Pressable>
          </View>

          <View style={[s.webWrap, { height: webHeight }]}>
            {html ? (
              <WebView
                style={s.webView}
                originWhitelist={["*"]}
                javaScriptEnabled
                domStorageEnabled
                scrollEnabled
                nestedScrollEnabled
                source={{
                  html,
                  baseUrl: `https://${authDomain}`,
                }}
                onMessage={handleMessage}
                onError={() => onError("Could not load Google reCAPTCHA. Check your connection.")}
                onHttpError={() => onError("Could not load security check.")}
              />
            ) : null}

            {widgetLoading || !html ? (
              <View style={s.loadingOverlay} pointerEvents="none">
                <ActivityIndicator color={colors.purple} />
                <Text style={s.loadingText}>Loading verification check…</Text>
              </View>
            ) : null}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(33, 24, 43, 0.55)",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 16,
  },
  sheet: {
    backgroundColor: colors.white,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    maxHeight: "94%",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 16.5,
    fontWeight: "800",
    color: colors.ink,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  closeText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  webWrap: {
    minHeight: 420,
    flexShrink: 1,
    backgroundColor: colors.white,
    position: "relative",
  },
  webView: {
    flex: 1,
    backgroundColor: colors.white,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: colors.muted,
  },
});
