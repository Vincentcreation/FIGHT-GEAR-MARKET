import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const connectedPortal =
  process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase";

let browserClient: SupabaseClient | undefined;

export function getBrowserSupabase(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("The marketplace client requires a browser.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Marketplace connection is not configured.");
  }
  browserClient ??= createClient(url, key, {
    auth: { storageKey: "fgm-supabase-auth" },
  });
  return browserClient;
}
