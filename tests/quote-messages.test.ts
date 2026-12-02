import { describe, expect, it } from "vitest";
import { getDeliveryQuote } from "@/lib/delivery-rules";
import { CUSTOM_QUOTE_MESSAGE, formatFee, quoteMessage } from "@/lib/quote-messages";

describe("formatFee", () => {
  it.each([
    [4000, "$40"],
    [5500, "$55"],
    [4050, "$40.50"],
  ])("%i cents is %s", (cents, text) => {
    expect(formatFee(cents)).toBe(text);
  });
});

describe("quoteMessage", () => {
  it("custom quote uses the exact wording from the brief", () => {
    expect(CUSTOM_QUOTE_MESSAGE).toBe("Call for a custom quote: (352) 528-1255");
    const quote = getDeliveryQuote({ zip: "32601", baleType: "3-string", bales: 1 });
    expect(quoteMessage(quote, "3-string")).toBe("Call for a custom quote: (352) 528-1255");
  });

  it("unknown ZIP tells the customer to call for a quote", () => {
    const quote = getDeliveryQuote({ zip: "90210", baleType: "3-string", bales: 50 });
    expect(quoteMessage(quote, "3-string")).toBe(
      "We don't have delivery pricing for that ZIP code yet. Call for a quote: (352) 528-1255",
    );
  });

  it("qualified shows the fee and zone", () => {
    expect(quoteMessage(getDeliveryQuote({ zip: "32621", baleType: "3-string", bales: 10 }), "3-string")).toBe(
      "Your order qualifies for delivery. Delivery fee: $40 (Zone 1).",
    );
    expect(quoteMessage(getDeliveryQuote({ zip: "34470", baleType: "2-string", bales: 40 }), "2-string")).toBe(
      "Your order qualifies for delivery. Delivery fee: $55 (Zone 2).",
    );
  });

  it("below minimum says how many more bales, singular", () => {
    const quote = getDeliveryQuote({ zip: "32696", baleType: "3-string", bales: 9 });
    expect(quoteMessage(quote, "3-string")).toBe(
      "Your order doesn't qualify for delivery yet. Zone 1 needs at least 10 three-string bales, so add 1 more bale.",
    );
  });

  it("below minimum says how many more bales, plural, and names the bale type ordered", () => {
    const quote = getDeliveryQuote({ zip: "32669", baleType: "2-string", bales: 25 });
    expect(quoteMessage(quote, "2-string")).toBe(
      "Your order doesn't qualify for delivery yet. Zone 2 needs at least 40 two-string bales, so add 15 more bales.",
    );
  });
});
