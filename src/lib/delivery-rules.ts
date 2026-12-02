// Delivery rules for hay delivery requests. Pure functions only: no I/O, no database, no UI.
// Inputs are validated before they get here (see validation.ts); the guard below only catches misuse.

export const BALE_TYPES = ["2-string", "3-string"] as const;
export type BaleType = (typeof BALE_TYPES)[number];

/** Sample road mileage from the store, hardcoded per the brief. Not real distances. */
export const ZIP_ROAD_MILES: Readonly<Record<string, number>> = {
  "32696": 3.0,
  "32621": 25.0,
  "32669": 25.1,
  "34470": 40.0,
  "32601": 40.1,
};

export type Zone = {
  zone: 1 | 2;
  /** Inclusive upper limit: exactly 25.0 is Zone 1, exactly 40.0 is Zone 2. */
  maxMiles: number;
  feeCents: number;
  minimumBales: Record<BaleType, number>;
};

/** Ordered nearest first. Anything past the last zone is a custom quote. */
const ZONES: readonly Zone[] = [
  { zone: 1, maxMiles: 25.0, feeCents: 4000, minimumBales: { "3-string": 10, "2-string": 15 } },
  { zone: 2, maxMiles: 40.0, feeCents: 5500, minimumBales: { "3-string": 25, "2-string": 40 } },
];

export type Quote =
  | { outcome: "qualified"; zone: 1 | 2; miles: number; feeCents: number }
  | {
      outcome: "below_minimum";
      zone: 1 | 2;
      miles: number;
      feeCents: number;
      minimum: number;
      balesShort: number;
    }
  | { outcome: "custom_quote"; miles: number }
  | { outcome: "unknown_zip" };

export type QuoteInput = { zip: string; baleType: BaleType; bales: number };

export function zoneForMiles(miles: number): Zone | null {
  return ZONES.find((z) => miles <= z.maxMiles) ?? null;
}

export function getDeliveryQuote({ zip, baleType, bales }: QuoteInput): Quote {
  if (!Number.isInteger(bales) || bales < 1) {
    throw new RangeError(`bales must be a whole number of 1 or more, got ${bales}`);
  }

  // Object.hasOwn so a ZIP like "toString" can never match something on the prototype.
  if (!Object.hasOwn(ZIP_ROAD_MILES, zip)) return { outcome: "unknown_zip" };
  const miles = ZIP_ROAD_MILES[zip];

  const zone = zoneForMiles(miles);
  if (!zone) return { outcome: "custom_quote", miles };

  // One bale type per request: only the minimum for the chosen type applies.
  const minimum = zone.minimumBales[baleType];
  const base = { zone: zone.zone, miles, feeCents: zone.feeCents };
  if (bales < minimum) {
    return { outcome: "below_minimum", ...base, minimum, balesShort: minimum - bales };
  }
  return { outcome: "qualified", ...base };
}
