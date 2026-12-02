// Server-only Supabase access. Uses the publishable key, so RLS governs the app's own writes:
// the app holds no key that could read requests or bypass the policies.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SaveRequest } from "@/lib/delivery-request";

let client: SupabaseClient | undefined;

function publicClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set. See .env.example.");
  }
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const saveDeliveryRequest: SaveRequest = async (row) => {
  // No .select() after the insert: the public role cannot read rows back, so asking for them would fail.
  const { error } = await publicClient().from("delivery_requests").insert(row);
  if (error) {
    // Log the code and message only. error.details can contain the customer's row.
    console.error("delivery_requests insert failed:", error.code, error.message);
    return { ok: false };
  }
  return { ok: true };
};
