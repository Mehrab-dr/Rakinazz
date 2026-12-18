import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canonicalUnitFor,
  convert,
  fromCanonical,
  resolveUnit,
  ROUND_TRIP_RELATIVE_TOLERANCE,
  toCanonical,
  type QuantityType,
} from "./unitRegistry";

const quantityUnits = [
  { type: "creatinine", units: ["umol/L", "mg/dL"] },
  { type: "glucose", units: ["mmol/L", "mg/dL"] },
  { type: "urea", units: ["mmol/L", "mg/dL"] },
  { type: "hba1c", units: ["mmol/mol", "%"] },
  { type: "age", units: ["year"] },
  { type: "weight", units: ["kg", "lb"] },
  { type: "height", units: ["m", "cm", "in"] },
  { type: "temperature", units: ["degC", "degF", "K"] },
] as const satisfies ReadonlyArray<{
  type: QuantityType;
  units: ReadonlyArray<string>;
}>;

describe("unit registry", () => {
  for (const { type, units } of quantityUnits) {
    for (const unit of units) {
      it(`round-trips ${type} in ${unit} within relative tolerance ${ROUND_TRIP_RELATIVE_TOLERANCE}`, () => {
        fc.assert(
          fc.property(
            fc.integer({ min: -100_000_000, max: 100_000_000 }),
            (milliValue) => {
              const original = new Decimal(milliValue).div(1000);
              const originalQuantity = {
                type,
                value: original,
                unit,
              };
              const canonicalValue = toCanonical(originalQuantity);
              const roundTripped = fromCanonical(
                type,
                canonicalValue,
                unit,
              );
              const tolerance = new Decimal(ROUND_TRIP_RELATIVE_TOLERANCE).mul(
                Decimal.max(1, original.abs()),
              );

              expect(
                roundTripped.value.minus(original).abs().lte(tolerance),
              ).toBe(true);
            },
          ),
        );
      });
    }
  }

  it("does not choose a default when a unit is missing", () => {
    expect(() => resolveUnit("weight", undefined)).toThrow(
      "An explicit unit is required for weight.",
    );
  });

  it("throws for an unknown unit", () => {
    expect(() => resolveUnit("weight", "stone")).toThrow(
      'Unknown unit "stone" for weight.',
    );
  });

  it("rejects values that are not finite decimals", () => {
    expect(() =>
      toCanonical({ type: "weight", value: "not-a-number", unit: "kg" }),
    ).toThrow("Quantity values must be valid decimal numbers.");
  });

  it("exposes a canonical unit and display precision for every supported unit", () => {
    for (const { type, units } of quantityUnits) {
      expect(units).toContain(canonicalUnitFor(type));

      for (const unitId of units) {
        const unit = resolveUnit(type, unitId);
        expect(Number.isInteger(unit.displayPrecision)).toBe(true);
        expect(unit.displayPrecision).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("converts between explicitly selected units", () => {
    const converted = convert(
      { type: "weight", value: "1", unit: "lb" },
      "kg",
    );

    expect(converted.value.toString()).toBe("0.45359237");
    expect(converted.unit).toBe("kg");
  });

  it("uses the registered clinical analyte conversion relationships", () => {
    expect(
      convert({ type: "creatinine", value: "1", unit: "mg/dL" }, "umol/L")
        .value.toString(),
    ).toBe("88.4");
    expect(
      convert({ type: "glucose", value: "100", unit: "mg/dL" }, "mmol/L")
        .value.toString(),
    ).toBe("5.55");
    expect(
      convert({ type: "urea", value: "10", unit: "mg/dL" }, "mmol/L")
        .value.toString(),
    ).toBe("1.665");
    expect(
      convert({ type: "hba1c", value: "6", unit: "%" }, "mmol/mol")
        .value.toString(),
    ).toBe("42.07665");
  });

  it("uses the registered SI conversions for height and temperature", () => {
    expect(
      convert({ type: "height", value: "100", unit: "cm" }, "m").value.toString(),
    ).toBe("1");
    expect(
      convert({ type: "temperature", value: "32", unit: "degF" }, "degC")
        .value.toString(),
    ).toBe("0");
    expect(
      convert({ type: "temperature", value: "273.15", unit: "K" }, "degC")
        .value.toString(),
    ).toBe("0");
  });
});
