import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppRole } from "@jain-yatra/shared";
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
  organiserId: string | null;
  notifyDiscovery: boolean;
  notifyBooking: boolean;
  notifyTravel: boolean;
};

type SessionValue = {
  session: Session | null;
  profile: AppProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function loadProfile(userId: string): Promise<AppProfile | null> {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, full_name, phone, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile) return null;

  const { data: extra } = await supabase
    .from("user_profiles")
    .select("date_of_birth, home_city_id, email, photo_path, notify_discovery, notify_booking, notify_travel")
    .eq("user_id", userId)
    .maybeSingle();

  let organiserId: string | null = null;
  if (profile.role === "organiser") {
    const { data } = await supabase.rpc("get_my_organiser");
    organiserId = (data as { id?: string } | null)?.id ?? null;
  }

  const role = profile.role as AppRole;
  return {
    userId,
    role,
    fullName: profile.full_name ?? "",
    phone: profile.phone,
    isActive: profile.is_active,
    profileComplete: role !== "user" || Boolean(extra?.date_of_birth && extra.home_city_id && profile.full_name),
    homeCityId: extra?.home_city_id ?? null,
    email: extra?.email ?? null,
    photoPath: extra?.photo_path ?? null,
    dateOfBirth: extra?.date_of_birth ?? null,
    organiserId,
    notifyDiscovery: extra?.notify_discovery ?? true,
    notifyBooking: extra?.notify_booking ?? true,
    notifyTravel: extra?.notify_travel ?? true,
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const next = data.session;
    setSession(next);
    if (!next) {
      setProfile(null);
      return;
    }
    const loaded = await loadProfile(next.user.id);
    setProfile(loaded);
    if (loaded?.isActive) void registerPushToken(next.user.id);
  }, []);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void refresh();
    });
    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      profile,
      loading,
      refresh,
      signOut: async () => {
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
      },
    }),
    [session, profile, loading, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("SessionProvider is missing");
  return value;
}
