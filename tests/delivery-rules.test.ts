import { describe, expect, it } from "vitest";
import {
  getDeliveryQuote,
  zoneForMiles,
  ZIP_ROAD_MILES,
  type BaleType,
} from "@/lib/delivery-rules";

describe("sample ZIP data", () => {
  it("holds exactly the five ZIPs and mileages from the brief", () => {
    expect(ZIP_ROAD_MILES).toEqual({
      "32696": 3.0,
      "32621": 25.0,
      "32669": 25.1,
      "34470": 40.0,
      "32601": 40.1,
    });
  });
});

describe("zoneForMiles", () => {
  it.each([
    [0, 1],
    [3.0, 1],
    [24.9, 1],
    [25.0, 1], // boundary is inclusive: exactly 25.0 is Zone 1
    [25.1, 2],
    [39.9, 2],
    [40.0, 2], // boundary is inclusive: exactly 40.0 is Zone 2
  ])("%s miles is Zone %s", (miles, zone) => {
    expect(zoneForMiles(miles)?.zone).toBe(zone);
  });

  it.each([40.1, 100])("%s miles is outside both zones", (miles) => {
    expect(zoneForMiles(miles)).toBeNull();
  });
});

describe("getDeliveryQuote with the five sample ZIPs", () => {
  it("32696 (3.0 mi) is Zone 1 at $40", () => {
    expect(getDeliveryQuote({ zip: "32696", baleType: "3-string", bales: 10 })).toEqual({
      outcome: "qualified",
      zone: 1,
      miles: 3.0,
      feeCents: 4000,
    });
  });

  it("32621 (exactly 25.0 mi) is Zone 1 at $40, so the Zone 1 minimum applies", () => {
    expect(getDeliveryQuote({ zip: "32621", baleType: "3-string", bales: 10 })).toEqual({
      outcome: "qualified",
      zone: 1,
      miles: 25.0,
      feeCents: 4000,
    });
    expect(getDeliveryQuote({ zip: "32621", baleType: "2-string", bales: 15 })).toEqual({
      outcome: "qualified",
      zone: 1,
      miles: 25.0,
      feeCents: 4000,
    });
  });

  it("32669 (25.1 mi) is Zone 2 at $55", () => {
    expect(getDeliveryQuote({ zip: "32669", baleType: "3-string", bales: 25 })).toEqual({
      outcome: "qualified",
      zone: 2,
      miles: 25.1,
      feeCents: 5500,
    });
  });

  it("34470 (exactly 40.0 mi) is Zone 2 at $55, not a custom quote", () => {
    expect(getDeliveryQuote({ zip: "34470", baleType: "2-string", bales: 40 })).toEqual({
      outcome: "qualified",
      zone: 2,
      miles: 40.0,
      feeCents: 5500,
    });
    expect(getDeliveryQuote({ zip: "34470", baleType: "3-string", bales: 24 })).toEqual({
      outcome: "below_minimum",
      zone: 2,
      miles: 40.0,
      feeCents: 5500,
      minimum: 25,
      balesShort: 1,
    });
  });

  it("32601 (40.1 mi) is a custom quote with no minimum, whatever the order", () => {
    expect(getDeliveryQuote({ zip: "32601", baleType: "3-string", bales: 1 })).toEqual({
      outcome: "custom_quote",
      miles: 40.1,
    });
    expect(getDeliveryQuote({ zip: "32601", baleType: "2-string", bales: 500 })).toEqual({
      outcome: "custom_quote",
      miles: 40.1,
    });
  });
});

describe("zone minimums, one bale type per request", () => {
  // 32696 is Zone 1 (3.0 mi), 32669 is Zone 2 (25.1 mi)
  it.each<[string, string, BaleType, number, number, number]>([
    // label,   zip,    bale type,  bales, minimum, short
    ["Zone 1", "32696", "3-string", 9, 10, 1],
    ["Zone 1", "32696", "3-string", 1, 10, 9],
    ["Zone 1", "32696", "2-string", 14, 15, 1],
    ["Zone 1", "32696", "2-string", 10, 15, 5], // 10 meets the 3-string minimum, not the 2-string one
    ["Zone 2", "32669", "3-string", 24, 25, 1],
    ["Zone 2", "32669", "3-string", 1, 25, 24],
    ["Zone 2", "32669", "2-string", 39, 40, 1],
    ["Zone 2", "32669", "2-string", 25, 40, 15], // 25 meets the 3-string minimum, not the 2-string one
  ])("%s, %s, %s: %i bales vs minimum %i is %i short", (_label, zip, baleType, bales, minimum, short) => {
    expect(getDeliveryQuote({ zip, baleType, bales })).toMatchObject({
      outcome: "below_minimum",
      minimum,
      balesShort: short,
    });
  });

  it.each<[string, BaleType, number]>([
    ["32696", "3-string", 10],
    ["32696", "2-string", 15],
    ["32669", "3-string", 25],
    ["32669", "2-string", 40],
    ["32669", "3-string", 1000],
  ])("%s, %s: %i bales qualifies", (zip, baleType, bales) => {
    expect(getDeliveryQuote({ zip, baleType, bales }).outcome).toBe("qualified");
  });

  it("a below-minimum quote still carries the zone and fee", () => {
    expect(getDeliveryQuote({ zip: "32696", baleType: "2-string", bales: 14 })).toEqual({
      outcome: "below_minimum",
      zone: 1,
      miles: 3.0,
      feeCents: 4000,
      minimum: 15,
      balesShort: 1,
    });
  });
});

describe("unknown ZIP", () => {
  it.each(["90210", "00000", "32697"])("%s is not in the list, so it is unknown_zip", (zip) => {
    expect(getDeliveryQuote({ zip, baleType: "3-string", bales: 50 })).toEqual({
      outcome: "unknown_zip",
    });
  });
});

describe("guards against input that skipped validation", () => {
  it.each([0, -1, 1.5, Number.NaN])("throws for %s bales", (bales) => {
    expect(() => getDeliveryQuote({ zip: "32696", baleType: "3-string", bales })).toThrow(RangeError);
  });
});
