import { describe, expect, it, vi } from "vitest";
import {
  processDeliveryRequest,
  SAVE_FAILED_MESSAGE,
  type DeliveryRequestRow,
  type SaveRequest,
} from "@/lib/delivery-request";
import { formDataToInput } from "@/lib/validation";

const input = {
  name: "Ann Smith",
  phone: "(352) 528-1255",
  zip: "32696",
  baleType: "3-string",
  bales: "10",
};

const savesOk = () => vi.fn<SaveRequest>().mockResolvedValue({ ok: true });

describe("processDeliveryRequest", () => {
  it("never saves invalid input, and returns the field errors and what was typed", async () => {
    const save = savesOk();
    const state = await processDeliveryRequest({ ...input, zip: "1234", bales: "0" }, save);

    expect(save).not.toHaveBeenCalled();
    expect(state).toEqual({
      status: "invalid",
      fieldErrors: { zip: "Enter a 5-digit ZIP code.", bales: "Order at least 1 bale." },
      values: { ...input, zip: "1234", bales: "0" },
    });
  });

  it("saves a qualified request with the quote computed on the server", async () => {
    const save = savesOk();
    const state = await processDeliveryRequest(input, save);

    expect(save).toHaveBeenCalledExactlyOnceWith({
      name: "Ann Smith",
      phone: "+13525281255",
      zip: "32696",
      bale_type: "3-string",
      bale_count: 10,
      outcome: "qualified",
      zone: 1,
      road_miles: 3.0,
      delivery_fee_cents: 4000,
    } satisfies DeliveryRequestRow);
    expect(state).toEqual({
      status: "saved",
      outcome: "qualified",
      message: "Your order qualifies for delivery. Delivery fee: $40 (Zone 1).",
      values: input,
    });
  });

  it("ignores a fee and outcome posted with the form", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ ...input, zip: "32601" })) form.set(key, value);
    form.set("feeCents", "0");
    form.set("outcome", "qualified");
    form.set("delivery_fee_cents", "1");

    const save = savesOk();
    await processDeliveryRequest(formDataToInput(form), save);

    expect(save.mock.calls[0][0]).toMatchObject({
      outcome: "custom_quote",
      zone: null,
      road_miles: 40.1,
      delivery_fee_cents: null,
    });
  });

  it("saves a below-minimum request too, and tells the customer how many more bales", async () => {
    const save = savesOk();
    const state = await processDeliveryRequest({ ...input, zip: "32669", baleType: "2-string", bales: "39" }, save);

    expect(save.mock.calls[0][0]).toMatchObject({
      outcome: "below_minimum",
      zone: 2,
      road_miles: 25.1,
      delivery_fee_cents: 5500,
    });
    expect(state).toMatchObject({
      status: "saved",
      outcome: "below_minimum",
      message:
        "Your order doesn't qualify for delivery yet. Zone 2 needs at least 40 two-string bales, so add 1 more bale.",
    });
  });

  it("saves an unknown ZIP with no zone, miles or fee", async () => {
    const save = savesOk();
    const state = await processDeliveryRequest({ ...input, zip: "90210" }, save);

    expect(save.mock.calls[0][0]).toMatchObject({
      outcome: "unknown_zip",
      zone: null,
      road_miles: null,
      delivery_fee_cents: null,
    });
    expect(state).toMatchObject({ status: "saved", outcome: "unknown_zip" });
  });

  it("does not report success when the save fails", async () => {
    const save = vi.fn<SaveRequest>().mockResolvedValue({ ok: false });
    const state = await processDeliveryRequest(input, save);

    expect(state).toEqual({ status: "error", message: SAVE_FAILED_MESSAGE, values: input });
    expect(SAVE_FAILED_MESSAGE).toContain("(352) 528-1255");
  });

  it("does not report success when the save throws", async () => {
    const save = vi.fn<SaveRequest>().mockRejectedValue(new Error("network down"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const state = await processDeliveryRequest(input, save);

    expect(state).toEqual({ status: "error", message: SAVE_FAILED_MESSAGE, values: input });
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });
});
