// Customer-facing wording for a delivery quote. Kept apart from the rules so wording changes never touch pricing.
import type { BaleType, Quote } from "@/lib/delivery-rules";

export const STORE_PHONE = "(352) 528-1255";
export const CUSTOM_QUOTE_MESSAGE = `Call for a custom quote: ${STORE_PHONE}`;
export const UNKNOWN_ZIP_MESSAGE = `We don't have delivery pricing for that ZIP code yet. Call for a quote: ${STORE_PHONE}`;

const BALE_TYPE_WORDS: Record<BaleType, string> = {
  "2-string": "two-string",
  "3-string": "three-string",
};

export function formatFee(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function quoteMessage(quote: Quote, baleType: BaleType): string {
  switch (quote.outcome) {
    case "qualified":
      return `Your order qualifies for delivery. Delivery fee: ${formatFee(quote.feeCents)} (Zone ${quote.zone}).`;
    case "below_minimum": {
      const more = quote.balesShort === 1 ? "1 more bale" : `${quote.balesShort} more bales`;
      return (
        `Your order doesn't qualify for delivery yet. Zone ${quote.zone} needs at least ` +
        `${quote.minimum} ${BALE_TYPE_WORDS[baleType]} bales, so add ${more}.`
      );
    }
    case "custom_quote":
      return CUSTOM_QUOTE_MESSAGE;
    case "unknown_zip":
      return UNKNOWN_ZIP_MESSAGE;
    default: {
      const unhandled: never = quote;
      throw new Error(`Unhandled quote outcome: ${JSON.stringify(unhandled)}`);
    }
  }
}
