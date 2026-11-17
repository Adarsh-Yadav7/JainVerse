import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { env, hasSupabaseKey } from "@/src/lib/env";

export const supabase = createClient(
  hasSupabaseKey ? env.supabaseUrl : "https://example.supabase.co",
  hasSupabaseKey ? env.supabaseAnonKey : "missing-anon-key",
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
