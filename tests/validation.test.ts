import { describe, expect, it } from "vitest";
import {
  formDataToInput,
  MAX_BALES,
  normalizeUsPhone,
  validateDeliveryRequest,
} from "@/lib/validation";

const valid = {
  name: "Ann Smith",
  phone: "(352) 528-1255",
  zip: "32696",
  baleType: "3-string",
  bales: "10",
};

function errorsFor(overrides: Record<string, unknown>) {
  const result = validateDeliveryRequest({ ...valid, ...overrides });
  if (result.ok) throw new Error("expected validation to fail");
  return result.fieldErrors;
}

describe("normalizeUsPhone", () => {
  it.each([
    "(352) 528-1255",
    "352-528-1255",
    "352.528.1255",
    "3525281255",
    "+1 352 528 1255",
    "1-352-528-1255",
    "+1 (352) 528-1255",
  ])("accepts %s as +13525281255", (input) => {
    expect(normalizeUsPhone(input)).toBe("+13525281255");
  });

  it.each([
    ["352528125", "9 digits"],
    ["23525281255", "11 digits not starting with 1"],
    ["0525281255", "area code starts with 0"],
    ["1525281255", "area code starts with 1"],
    ["3520281255", "exchange starts with 0"],
    ["3521281255", "exchange starts with 1"],
    ["352-528-CALL", "letters"],
    ["352-528-1255 x12", "extension"],
    ["+44 20 7946 0958", "non-US country code"],
    ["+3525281255", "plus without country code 1"],
    ["", "empty"],
  ])("rejects %s (%s)", (input) => {
    expect(normalizeUsPhone(input)).toBeNull();
  });
});

describe("validateDeliveryRequest", () => {
  it("accepts a valid request and returns normalised values", () => {
    expect(validateDeliveryRequest(valid)).toEqual({
      ok: true,
      data: { name: "Ann Smith", phone: "+13525281255", zip: "32696", baleType: "3-string", bales: 10 },
    });
  });

  it("trims whitespace around every text field", () => {
    const result = validateDeliveryRequest({
      name: "  Ann Smith ",
      phone: " 352 528 1255 ",
      zip: " 32696 ",
      baleType: "2-string",
      bales: " 15 ",
    });
    expect(result).toEqual({
      ok: true,
      data: { name: "Ann Smith", phone: "+13525281255", zip: "32696", baleType: "2-string", bales: 15 },
    });
  });

  it("drops fields that are not part of the form, such as a posted fee", () => {
    const result = validateDeliveryRequest({ ...valid, feeCents: "0", outcome: "qualified" });
    expect(result.ok && Object.keys(result.data).sort()).toEqual(["baleType", "bales", "name", "phone", "zip"]);
  });

  describe("name", () => {
    it.each(["", "   "])("rejects %j", (name) => {
      expect(errorsFor({ name }).name).toBe("Enter your name.");
    });

    it("accepts 100 characters and rejects 101", () => {
      expect(validateDeliveryRequest({ ...valid, name: "a".repeat(100) }).ok).toBe(true);
      expect(errorsFor({ name: "a".repeat(101) }).name).toBe("Name must be 100 characters or fewer.");
    });
  });

  describe("phone", () => {
    it("asks for a phone number when blank", () => {
      expect(errorsFor({ phone: "" }).phone).toBe("Enter your phone number.");
    });

    it("rejects a number that is not a valid US number", () => {
      expect(errorsFor({ phone: "123-456-7890" }).phone).toBe(
        "Enter a valid US phone number, like (352) 528-1255.",
      );
    });
  });

  describe("ZIP code", () => {
    it.each(["", "1234", "123456", "3269a", "32696-1234"])("rejects %j", (zip) => {
      expect(errorsFor({ zip }).zip).toBe("Enter a 5-digit ZIP code.");
    });
  });

  describe("bale type", () => {
    it.each(["", "4-string", "2-STRING", "2 string"])("rejects %j", (baleType) => {
      expect(errorsFor({ baleType }).baleType).toBe("Choose 2-string or 3-string bales.");
    });
  });

  describe("number of bales", () => {
    it.each([
      ["1", 1],
      ["010", 10],
      [String(MAX_BALES), MAX_BALES],
    ])("accepts %j as %i", (bales, expected) => {
      const result = validateDeliveryRequest({ ...valid, bales });
      expect(result.ok && result.data.bales).toBe(expected);
    });

    it.each(["", " ", "abc", "abc,def", "1.5", "-1", "1e1", "+5"])("rejects %j as not a whole number", (bales) => {
      expect(errorsFor({ bales }).bales).toBe("Enter a whole number of bales.");
    });

    it.each(["1,000", "10,000", "1,5", " 2,500 "])("rejects %j and asks for the number without commas", (bales) => {
      expect(errorsFor({ bales }).bales).toBe("Type the number without commas, like 1000.");
    });

    it("rejects 0", () => {
      expect(errorsFor({ bales: "0" }).bales).toBe("Order at least 1 bale.");
    });

    it("rejects more than the cap", () => {
      expect(errorsFor({ bales: String(MAX_BALES + 1) }).bales).toBe(
        "For more than 10,000 bales, call us at (352) 528-1255.",
      );
      expect(errorsFor({ bales: "99999999999999999999" }).bales).toBe(
        "For more than 10,000 bales, call us at (352) 528-1255.",
      );
    });
  });

  it("reports every invalid field at once", () => {
    const result = validateDeliveryRequest({ name: "", phone: "", zip: "", baleType: "", bales: "" });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.fieldErrors).sort()).toEqual([
      "baleType",
      "bales",
      "name",
      "phone",
      "zip",
    ]);
  });

  it("rejects values that are not strings, as a hand-made POST could send", () => {
    const result = validateDeliveryRequest({ ...valid, bales: 10, name: ["Ann"] });
    expect(!result.ok && Object.keys(result.fieldErrors).sort()).toEqual(["bales", "name"]);
  });
});

describe("formDataToInput", () => {
  it("reads the five fields and treats missing ones as blank", () => {
    const form = new FormData();
    form.set("name", "Ann");
    form.set("feeCents", "0");
    expect(formDataToInput(form)).toEqual({ name: "Ann", phone: "", zip: "", baleType: "", bales: "" });
  });

  it("treats an uploaded file as blank rather than passing it through", () => {
    const form = new FormData();
    form.set("name", new Blob(["x"]), "x.txt");
    expect(formDataToInput(form).name).toBe("");
  });
});
