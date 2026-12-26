import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  resolveNotificationTarget,
  type NotificationPayload,
  type NotificationTargetRoute,
} from "@/src/features/notifications/notificationHelpers";
import { supabase } from "@/src/lib/supabase";

let handlerConfigured = false;
let lastHandledNotificationId: string | null = null;

function getEasProjectId(): string | undefined {
  const fromExtra = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof fromExtra === "string" && fromExtra.trim()) return fromExtra.trim();
  const fromEas = Constants.easConfig?.projectId;
  if (typeof fromEas === "string" && fromEas.trim()) return fromEas.trim();
  return undefined;
}

export async function ensurePushHandler() {
  if (handlerConfigured) return;
  try {
    const Notifications = await import("expo-notifications");
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch {
    // Expo Go / unsupported runtime still keeps in-app notifications working.
  }
}

export async function registerPushToken(userId: string) {
  try {
    await ensurePushHandler();
    const Notifications = await import("expo-notifications");

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "JainVerse Alerts",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#6845B8",
      });
    }

    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;

    const projectId = getEasProjectId();
    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    if (!token.data) return;

    const platform =
      Platform.OS === "ios"
        ? "expo-ios"
        : Platform.OS === "android"
          ? "expo-android"
          : "expo";

    await supabase.from("device_tokens").upsert(
      { user_id: userId, token: token.data, platform },
      { onConflict: "token" },
    );
  } catch {
    // Expo Go and missing Firebase/APNs credentials still leave in-app notifications working.
  }
}

export type PushTapPayload = {
  title: string;
  body: string;
  data: NotificationPayload;
  role: string | null | undefined;
};

export function resolvePushTapRoute(input: PushTapPayload): NotificationTargetRoute | { pathname: "/organiser/alerts" } | { pathname: "/organiser/yatra/[id]"; params: { id: string } } | { pathname: "/admin" } | { pathname: "/user/notifications" } {
  const { title, body, data, role } = input;

  if (role === "organiser") {
    if (data.yatra_id) {
      return { pathname: "/organiser/yatra/[id]", params: { id: String(data.yatra_id) } };
    }
    return { pathname: "/organiser/alerts" };
  }

  if (role === "admin") {
    return { pathname: "/admin" };
  }

  const target = resolveNotificationTarget({
    id: "push",
    category: "general",
    title,
    body,
    data,
    read_at: null,
    created_at: new Date().toISOString(),
  });
  return target ?? { pathname: "/user/notifications" };
}

export function subscribeToPushTaps(
  onTap: (tap: { title: string; body: string; data: NotificationPayload }) => void,
): () => void {
  let active = true;
  let removeListener: (() => void) | null = null;

  void (async () => {
    try {
      await ensurePushHandler();
      const Notifications = await import("expo-notifications");

      const handleResponse = (
        response: import("expo-notifications").NotificationResponse | null,
      ) => {
        if (!active || !response) return;
        const notif = response.notification;
        const id = notif.request.identifier;
        if (id && id === lastHandledNotificationId) return;
        lastHandledNotificationId = id ?? null;

        const content = notif.request.content;
        const rawData =
          content.data && typeof content.data === "object"
            ? (content.data as NotificationPayload)
            : {};
        onTap({
          title: content.title ?? "",
          body: content.body ?? "",
          data: rawData,
        });
      };

      const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
      removeListener = () => sub.remove();

      const last = await Notifications.getLastNotificationResponseAsync();
      handleResponse(last);
    } catch {
      // Unsupported runtime (e.g. Expo Go Android); ignore safely.
    }
  })();

  return () => {
    active = false;
    removeListener?.();
  };
}
