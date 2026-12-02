// Proves the RLS policies and grants on a real Supabase project, through the same API the app uses.
// Run with `npm run test:rls` (reads .env.local). Checks from the SQL editor or with the secret key prove
// nothing, because both bypass RLS; here the secret key is used only to set up and clean up.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toRow } from "@/lib/delivery-request";
import { getDeliveryQuote } from "@/lib/delivery-rules";

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY) {
  throw new Error("Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local.");
}

const PERMISSION_DENIED = "42501";
const CHECK_VIOLATION = "23514";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const newPublicClient = () => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, noSession);
const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, noSession);

// Every row and user this run creates carries the run id, so cleanup only touches its own data.
const runId = randomUUID().slice(0, 8);
const marker = `RLS test ${runId}`;
const row = {
  name: marker,
  phone: "+13525281255",
  zip: "32696",
  bale_type: "3-string",
  bale_count: 10,
  outcome: "qualified",
  zone: 1,
  road_miles: 3.0,
  delivery_fee_cents: 4000,
};

const userIds: string[] = [];

async function signedInUser(role: "staff" | "customer"): Promise<SupabaseClient> {
  const email = `rls-${role}-${runId}@example.com`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  userIds.push(data.user.id);

  if (role === "staff") {
    const { error: staffError } = await admin.from("staff_members").insert({ user_id: data.user.id });
    if (staffError) throw staffError;
  }

  const client = newPublicClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return client;
}

let anon: SupabaseClient;
let customer: SupabaseClient;
let staff: SupabaseClient;

beforeAll(async () => {
  anon = newPublicClient();
  customer = await signedInUser("customer");
  staff = await signedInUser("staff");
});

afterAll(async () => {
  await admin.from("delivery_requests").delete().like("name", `${marker}%`);
  // Deleting the users also removes the staff_members row (on delete cascade).
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
});

describe("anonymous visitor (publishable key, no login)", () => {
  it("can insert a request without asking for it back", async () => {
    const { error } = await anon.from("delivery_requests").insert(row);
    expect(error).toBeNull();
  });

  it("cannot read requests: permission denied, not just an empty list", async () => {
    const { data, error } = await anon.from("delivery_requests").select("*");
    expect(error?.code).toBe(PERMISSION_DENIED);
    expect(data).toBeNull();
  });

  it("cannot read back its own insert (which is why the app inserts without .select())", async () => {
    const { error } = await anon
      .from("delivery_requests")
      .insert({ ...row, name: `${marker} readback` })
      .select();
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("cannot update or delete requests", async () => {
    const update = await anon.from("delivery_requests").update({ bale_count: 999 }).eq("name", marker);
    expect(update.error?.code).toBe(PERMISSION_DENIED);

    const remove = await anon.from("delivery_requests").delete().eq("name", marker);
    expect(remove.error?.code).toBe(PERMISSION_DENIED);

    const { data } = await admin.from("delivery_requests").select("bale_count").eq("name", marker);
    expect(data).toEqual([{ bale_count: 10 }]);
  });

  it("cannot choose id or created_at", async () => {
    const { error } = await anon
      .from("delivery_requests")
      .insert({ ...row, name: `${marker} backdated`, created_at: "2000-01-01T00:00:00Z" });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("is stopped by the database checks when it skips the app's validation", async () => {
    const badPhone = await anon.from("delivery_requests").insert({ ...row, phone: "555-1234" });
    expect(badPhone.error?.code).toBe(CHECK_VIOLATION);

    const tooMany = await anon.from("delivery_requests").insert({ ...row, bale_count: 10_001 });
    expect(tooMany.error?.code).toBe(CHECK_VIOLATION);

    const impossibleQuote = await anon
      .from("delivery_requests")
      .insert({ ...row, outcome: "custom_quote", zone: null, delivery_fee_cents: 4000 });
    expect(impossibleQuote.error?.code).toBe(CHECK_VIOLATION);
  });

  it("cannot read the staff list", async () => {
    const { error } = await anon.from("staff_members").select("*");
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it.each([
    ["qualified", "32696", 10],
    ["below_minimum", "32669", 1],
    ["custom_quote", "32601", 1],
    ["unknown_zip", "90210", 1],
  ])("accepts the row the app builds for a %s request", async (outcome, zip, bales) => {
    const request = { name: `${marker} app ${outcome}`, phone: "+13525281255", zip, baleType: "3-string", bales } as const;
    const appRow = toRow(request, getDeliveryQuote({ zip, baleType: "3-string", bales }));
    expect(appRow.outcome).toBe(outcome);

    const { error } = await anon.from("delivery_requests").insert(appRow);
    expect(error).toBeNull();
  });
});

describe("signed-in user who is not staff", () => {
  it("can submit a request too", async () => {
    const { error } = await customer.from("delivery_requests").insert({ ...row, name: `${marker} customer` });
    expect(error).toBeNull();
  });

  it("sees no requests", async () => {
    const { data, error } = await customer.from("delivery_requests").select("*");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("cannot update or delete requests", async () => {
    const update = await customer.from("delivery_requests").update({ bale_count: 999 }).eq("name", marker);
    expect(update.error?.code).toBe(PERMISSION_DENIED);

    const remove = await customer.from("delivery_requests").delete().eq("name", marker);
    expect(remove.error?.code).toBe(PERMISSION_DENIED);
  });

  it("cannot read or add to the staff list", async () => {
    const read = await customer.from("staff_members").select("*");
    expect(read.error?.code).toBe(PERMISSION_DENIED);

    const { data: me } = await customer.auth.getUser();
    const promote = await customer.from("staff_members").insert({ user_id: me.user?.id });
    expect(promote.error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("staff user", () => {
  it("reads requests without a permission error (fails if authenticated lacks EXECUTE on private.is_staff())", async () => {
    const { data, error } = await staff
      .from("delivery_requests")
      .select("name, phone, zip, bale_type, bale_count, outcome, zone, road_miles, delivery_fee_cents")
      .in("name", [marker, `${marker} customer`])
      .order("name");
    expect(error).toBeNull();
    expect(data).toEqual([
      { ...row, road_miles: 3 },
      { ...row, name: `${marker} customer`, road_miles: 3 },
    ]);
  });

  it("still cannot update or delete requests", async () => {
    const update = await staff.from("delivery_requests").update({ bale_count: 999 }).eq("name", marker);
    expect(update.error?.code).toBe(PERMISSION_DENIED);

    const remove = await staff.from("delivery_requests").delete().eq("name", marker);
    expect(remove.error?.code).toBe(PERMISSION_DENIED);
  });
});
