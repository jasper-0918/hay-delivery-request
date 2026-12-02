// Handles one submitted request: validate, quote, save, and decide what the customer sees.
// The save function is passed in, so this runs in tests without a database.
import { getDeliveryQuote, type BaleType, type Quote } from "@/lib/delivery-rules";
import { quoteMessage, STORE_PHONE } from "@/lib/quote-messages";
import { validateDeliveryRequest, type DeliveryRequest, type FieldErrors, type FormField } from "@/lib/validation";

export type FormValues = Record<FormField, string>;

/** One row of public.delivery_requests, as inserted. id and created_at are set by the database. */
export type DeliveryRequestRow = {
  name: string;
  phone: string;
  zip: string;
  bale_type: BaleType;
  bale_count: number;
  outcome: Quote["outcome"];
  zone: 1 | 2 | null;
  road_miles: number | null;
  delivery_fee_cents: number | null;
};

export type SaveRequest = (row: DeliveryRequestRow) => Promise<{ ok: boolean }>;

/** `values` is what the customer typed, sent back so the form keeps it after submitting. */
export type SubmitState =
  | { status: "idle" }
  | { status: "invalid"; fieldErrors: FieldErrors; values: FormValues }
  | { status: "saved"; outcome: Quote["outcome"]; message: string; values: FormValues }
  | { status: "error"; message: string; values: FormValues };

export const SAVE_FAILED_MESSAGE = `We couldn't save your request. Please try again, or call us at ${STORE_PHONE}.`;

export function toRow(request: DeliveryRequest, quote: Quote): DeliveryRequestRow {
  const base = {
    name: request.name,
    phone: request.phone,
    zip: request.zip,
    bale_type: request.baleType,
    bale_count: request.bales,
    outcome: quote.outcome,
  };
  switch (quote.outcome) {
    case "qualified":
    case "below_minimum":
      return { ...base, zone: quote.zone, road_miles: quote.miles, delivery_fee_cents: quote.feeCents };
    case "custom_quote":
      return { ...base, zone: null, road_miles: quote.miles, delivery_fee_cents: null };
    case "unknown_zip":
      return { ...base, zone: null, road_miles: null, delivery_fee_cents: null };
  }
}

export async function processDeliveryRequest(values: FormValues, save: SaveRequest): Promise<SubmitState> {
  const result = validateDeliveryRequest(values);
  if (!result.ok) return { status: "invalid", fieldErrors: result.fieldErrors, values };

  const request = result.data;
  // The quote is always computed here, never taken from the form.
  const quote = getDeliveryQuote({ zip: request.zip, baleType: request.baleType, bales: request.bales });

  // Only report success once the row is actually saved: a "Thank you" for a lost request is the worst outcome.
  try {
    const saved = await save(toRow(request, quote));
    if (!saved.ok) return { status: "error", message: SAVE_FAILED_MESSAGE, values };
  } catch (error) {
    console.error("Saving delivery request failed:", error instanceof Error ? error.message : "unknown error");
    return { status: "error", message: SAVE_FAILED_MESSAGE, values };
  }

  return { status: "saved", outcome: quote.outcome, message: quoteMessage(quote, request.baleType), values };
}
