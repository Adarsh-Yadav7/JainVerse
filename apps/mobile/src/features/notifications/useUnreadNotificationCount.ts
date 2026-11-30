import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useId, useState } from "react";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";

export function useUnreadNotificationCount(): number {
  const { profile } = useSession();
  const [unreadCount, setUnreadCount] = useState(0);
  const instanceId = useId();

  const refreshCount = useCallback(async () => {
    if (!profile?.userId) {
      setUnreadCount(0);
      return;
    }
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.userId)
      .is("read_at", null);

    if (!error && typeof count === "number") {
      setUnreadCount(count);
    }
  }, [profile?.userId]);

  useFocusEffect(
    useCallback(() => {
      void refreshCount();
    }, [refreshCount]),
  );

  useEffect(() => {
    void refreshCount();
    if (!profile?.userId) return;

    const channel = supabase
      .channel(`organiser-unread-notifications-${profile.userId}-${instanceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.userId}`,
        },
        () => {
          void refreshCount();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.userId, instanceId, refreshCount]);

  return unreadCount;
}

