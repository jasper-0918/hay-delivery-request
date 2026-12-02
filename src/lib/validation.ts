// Input validation for a delivery request. Runs on the server for every submission; the browser's
// own checks are only a convenience. The database CHECK constraints repeat these rules as a last line.
import { z } from "zod";
import { BALE_TYPES } from "@/lib/delivery-rules";
import { STORE_PHONE } from "@/lib/quote-messages";

export const MAX_BALES = 10_000;
export const FORM_FIELDS = ["name", "phone", "zip", "baleType", "bales"] as const;
export type FormField = (typeof FORM_FIELDS)[number];

/**
 * Returns the number in E.164 form (+1XXXXXXXXXX), or null if it is not a valid US number.
 * Checks NANP structure only (area code and exchange start 2-9), not whether the number is assigned.
 */
export function normalizeUsPhone(input: string): string | null {
  const compact = input.replace(/[\s().-]/g, "");
  const match = /^(?:\+1|1)?(\d{10})$/.exec(compact);
  if (!match) return null;
  const national = match[1];
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(national) ? `+1${national}` : null;
}

const NAME_REQUIRED = "Enter your name.";
const PHONE_REQUIRED = "Enter your phone number.";
const ZIP_INVALID = "Enter a 5-digit ZIP code.";
const BALES_NOT_WHOLE = "Enter a whole number of bales.";
const BALES_HAS_COMMA = "Type the number without commas, like 1000.";

const deliveryRequestSchema = z.object({
  name: z
    .string({ error: NAME_REQUIRED })
    .trim()
    .min(1, NAME_REQUIRED)
    .max(100, "Name must be 100 characters or fewer."),
  phone: z
    .string({ error: PHONE_REQUIRED })
    .trim()
    .min(1, PHONE_REQUIRED)
    .transform((value, ctx) => {
      const e164 = normalizeUsPhone(value);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: `Enter a valid US phone number, like ${STORE_PHONE}.` });
        return z.NEVER;
      }
      return e164;
    }),
  zip: z.string({ error: ZIP_INVALID }).trim().regex(/^\d{5}$/, ZIP_INVALID),
  baleType: z.enum(BALE_TYPES, { error: "Choose 2-string or 3-string bales." }),
  bales: z
    .string({ error: BALES_NOT_WHOLE })
    .trim()
    // Digits with commas ("1,000") get their own message; this issue comes first, so it is the one shown.
    .refine((value) => !(value.includes(",") && /^[\d,]+$/.test(value)), BALES_HAS_COMMA)
    .regex(/^\d+$/, BALES_NOT_WHOLE)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(1, "Order at least 1 bale.")
        .max(MAX_BALES, `For more than 10,000 bales, call us at ${STORE_PHONE}.`),
    ),
});

export type DeliveryRequest = z.output<typeof deliveryRequestSchema>;
export type FieldErrors = Partial<Record<FormField, string>>;
export type ValidationResult = { ok: true; data: DeliveryRequest } | { ok: false; fieldErrors: FieldErrors };

/** Unknown keys (a posted fee, outcome, id) are dropped, never passed on. */
export function validateDeliveryRequest(raw: unknown): ValidationResult {
  const result = deliveryRequestSchema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: FieldErrors = {};
  for (const [field, messages] of Object.entries(z.flattenError(result.error).fieldErrors)) {
    if (messages?.[0]) fieldErrors[field as FormField] = messages[0];
  }
  return { ok: false, fieldErrors };
}

/** Picks the five form fields out of FormData. Missing fields and file uploads become blank strings. */
export function formDataToInput(formData: FormData): Record<FormField, string> {
  const input = {} as Record<FormField, string>;
  for (const field of FORM_FIELDS) {
    const value = formData.get(field);
    input[field] = typeof value === "string" ? value : "";
  }
  return input;
}
