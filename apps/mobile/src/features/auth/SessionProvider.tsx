import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { AppRole, LegalConsentStatusResponse } from "@jain-yatra/shared";
import { supabase } from "@/src/lib/supabase";
import { registerPushToken } from "@/src/services/push";

export type AppProfile = {
  userId: string;
  role: AppRole;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  profileComplete: boolean;
  homeCityId: string | null;
  email: string | null;
  photoPath: string | null;
  dateOfBirth: string | null;
  occupationCategory: string | null;
  occupationDetail: string | null;
  organiserId: string | null;
  notifyDiscovery: boolean;
  notifyBooking: boolean;
  notifyTravel: boolean;
};

type SessionValue = {
  session: Session | null;
  profile: AppProfile | null;
  legalStatus: LegalConsentStatusResponse | null;
  loading: boolean;
  refresh: (overrideSession?: Session | null) => Promise<AppProfile | null>;
  refreshLegalConsent: () => Promise<LegalConsentStatusResponse | null>;
  signOut: () => Promise<void>;
  unreadNotificationsCount: number;
  setUnreadNotificationsCount: Dispatch<SetStateAction<number>>;
  refreshUnreadNotifications: () => Promise<number>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function loadProfile(userId: string): Promise<AppProfile | null> {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, full_name, phone, is_active, account_status")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile) return null;

  const accountActive = Boolean(profile.is_active) && (profile.account_status ?? "active") === "active";

  const { data: extra } = await supabase
    .from("user_profiles")
    .select(
      "date_of_birth, home_city_id, email, photo_path, occupation_category, occupation_detail, notify_discovery, notify_booking, notify_travel",
    )
    .eq("user_id", userId)
    .maybeSingle();

  let organiserId: string | null = null;
  let organiserActive = true;
  if (profile.role === "organiser") {
    const { data } = await supabase.rpc("get_my_organiser");
    const orgRow = data as { id?: string; account_status?: string } | null;
    organiserId = orgRow?.id ?? null;
    organiserActive = (orgRow?.account_status ?? "active") === "active";
  }

  const rawRole = profile.role as string;
  const role = (rawRole === "user" ? "traveller" : rawRole) as AppRole;
  const occCategory = (extra?.occupation_category as string | null) ?? null;
  const occDetail = (extra?.occupation_detail as string | null) ?? null;
  const occComplete =
    Boolean(occCategory) &&
    (occCategory === "homemaker" || occCategory === "prefer_not_to_say" || Boolean(occDetail?.trim()));

  return {
    userId,
    role,
    fullName: profile.full_name ?? "",
    phone: profile.phone,
    isActive: accountActive && (role !== "organiser" || organiserActive),
    profileComplete:
      role !== "traveller" ||
      Boolean(
        profile.full_name?.trim() &&
          profile.phone?.trim() &&
          extra?.date_of_birth &&
          extra.home_city_id &&
          extra.photo_path?.trim() &&
          occComplete,
      ),
    homeCityId: extra?.home_city_id ?? null,
    email: extra?.email ?? null,
    photoPath: extra?.photo_path ?? null,
    dateOfBirth: extra?.date_of_birth ?? null,
    occupationCategory: occCategory,
    occupationDetail: occDetail,
    organiserId,
    notifyDiscovery: extra?.notify_discovery ?? true,
    notifyBooking: extra?.notify_booking ?? true,
    notifyTravel: extra?.notify_travel ?? true,
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [legalStatus, setLegalStatus] = useState<LegalConsentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  const userIdRef = useRef<string | null>(null);
  const inFlightRefreshRef = useRef<{ userId: string | null; promise: Promise<AppProfile | null> } | null>(null);

  const refreshLegalConsent = useCallback(async (role?: AppRole): Promise<LegalConsentStatusResponse | null> => {
    const activeRole = role ?? profile?.role;
    if (!activeRole || activeRole === "admin") {
      setLegalStatus(null);
      return null;
    }
    const { data, error } = await supabase.rpc("get_my_legal_consent_status");
    if (error || !data) {
      return null;
    }
    const parsed = data as LegalConsentStatusResponse;
    setLegalStatus(parsed);
    return parsed;
  }, [profile?.role]);

  const refreshUnreadNotifications = useCallback(async (explicitUserId?: string) => {
    const uid = explicitUserId ?? userIdRef.current;
    if (!uid) {
      setUnreadNotificationsCount(0);
      return 0;
    }
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .is("read_at", null);
    if (!error) {
      const nextCount = count ?? 0;
      setUnreadNotificationsCount(nextCount);
      return nextCount;
    }
    return 0;
  }, []);

  const refresh = useCallback(
    async (overrideSession?: Session | null): Promise<AppProfile | null> => {
      const targetUserId = overrideSession?.user.id ?? null;
      if (
        inFlightRefreshRef.current &&
        (overrideSession === undefined || inFlightRefreshRef.current.userId === targetUserId)
      ) {
        return inFlightRefreshRef.current.promise;
      }

      const task = (async (): Promise<AppProfile | null> => {
        const next =
          overrideSession !== undefined
            ? overrideSession
            : (await supabase.auth.getSession()).data.session;

        if (!next) {
          userIdRef.current = null;
          setSession(null);
          setProfile(null);
          setLegalStatus(null);
          setUnreadNotificationsCount(0);
          return null;
        }

        const loaded = await loadProfile(next.user.id);
        if (!loaded || !loaded.isActive) {
          if (loaded && !loaded.isActive) {
            await supabase.auth.signOut();
          }
          userIdRef.current = null;
          setSession(null);
          setProfile(null);
          setLegalStatus(null);
          setUnreadNotificationsCount(0);
          return loaded;
        }

        userIdRef.current = next.user.id;
        setSession(next);
        setProfile(loaded);
        await Promise.all([
          refreshUnreadNotifications(next.user.id),
          refreshLegalConsent(loaded.role),
        ]);
        void registerPushToken(next.user.id);
        return loaded;
      })();

      const entry = { userId: targetUserId, promise: task };
      inFlightRefreshRef.current = entry;
      try {
        return await task;
      } finally {
        if (inFlightRefreshRef.current === entry) {
          inFlightRefreshRef.current = null;
        }
      }
    },
    [refreshUnreadNotifications, refreshLegalConsent],
  );

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_OUT") {
        userIdRef.current = null;
        setSession(null);
        setProfile(null);
        setLegalStatus(null);
        setUnreadNotificationsCount(0);
        return;
      }
      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void refresh(nextSession);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  useEffect(() => {
    const uid = profile?.userId;
    if (!uid) return;
    void refreshUnreadNotifications(uid);

    const channel = supabase
      .channel(`unread-notifications-${uid}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${uid}`,
        },
        () => {
          void refreshUnreadNotifications(uid);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${uid}`,
        },
        () => {
          void refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.userId, refreshUnreadNotifications, refresh]);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      profile,
      legalStatus,
      loading,
      refresh,
      refreshLegalConsent: () => refreshLegalConsent(),
      signOut: async () => {
        userIdRef.current = null;
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        setLegalStatus(null);
        setUnreadNotificationsCount(0);
      },
      unreadNotificationsCount,
      setUnreadNotificationsCount,
      refreshUnreadNotifications: () => refreshUnreadNotifications(),
    }),
    [
      session,
      profile,
      legalStatus,
      loading,
      refresh,
      refreshLegalConsent,
      unreadNotificationsCount,
      refreshUnreadNotifications,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("SessionProvider is missing");
  return value;
}
