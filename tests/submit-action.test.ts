// The server action is a thin wrapper; this checks it wires FormData to the real save function.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { saveDeliveryRequest } = vi.hoisted(() => ({ saveDeliveryRequest: vi.fn() }));
vi.mock("@/lib/supabase/delivery-requests", () => ({ saveDeliveryRequest }));

import { submitDeliveryRequest } from "@/app/actions";

function formWith(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

describe("submitDeliveryRequest", () => {
  beforeEach(() => saveDeliveryRequest.mockReset().mockResolvedValue({ ok: true }));

  it("validates the form and saves through Supabase", async () => {
    const state = await submitDeliveryRequest(
      { status: "idle" },
      formWith({ name: "Ann", phone: "3525281255", zip: "34470", baleType: "3-string", bales: "25" }),
    );

    expect(saveDeliveryRequest).toHaveBeenCalledOnce();
    expect(saveDeliveryRequest.mock.calls[0][0]).toMatchObject({ outcome: "qualified", zone: 2 });
    expect(state.status).toBe("saved");
  });

  it("does not touch Supabase when the form is invalid", async () => {
    const state = await submitDeliveryRequest({ status: "idle" }, formWith({ name: "Ann" }));

    expect(saveDeliveryRequest).not.toHaveBeenCalled();
    expect(state.status).toBe("invalid");
  });
});
