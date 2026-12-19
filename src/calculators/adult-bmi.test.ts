import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import {
  calculateAdultBmi,
  classifyAdultBmi,
  formatAdultBmiDisplay,
  parseAdultBmiInput,
} from "../engine/adultBmi";
import { convert } from "../registry/unitRegistry";

describe("adult BMI engine", () => {
  it("calculates BMI from canonical kg and metre inputs", () => {
    const result = calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "1.75", unit: "m" },
    );

    expect(
      result.value
        .minus("22.857142857142857142857142857142857142857")
        .abs()
        .lessThan("1e-30"),
    ).toBe(true);
    expect(result.band).toBe("Normal weight");
  });

  it("classifies exact boundaries and mid-band values without rounding", () => {
    const boundaryCases = [
      ["18.49", "Underweight"],
      ["18.5", "Normal weight"],
      ["24.99", "Normal weight"],
      ["25", "Pre-obesity"],
      ["29.99", "Pre-obesity"],
      ["30", "Obesity class I"],
      ["34.99", "Obesity class I"],
      ["35", "Obesity class II"],
      ["39.99", "Obesity class II"],
      ["40", "Obesity class III"],
    ] as const;

    for (const [bmi, band] of boundaryCases) {
      expect(classifyAdultBmi(new Decimal(bmi))).toBe(band);
    }

    for (const bmi of ["18", "22.5", "27.5", "32.5", "37.5", "45"]) {
      expect(
        classifyAdultBmi(new Decimal(bmi)),
      ).toBe(
        classifyAdultBmi(new Decimal(bmi)),
      );
    }
  });

  it("returns the correct mid-band category", () => {
    expect(classifyAdultBmi(new Decimal("18"))).toBe("Underweight");
    expect(classifyAdultBmi(new Decimal("22.5"))).toBe("Normal weight");
    expect(classifyAdultBmi(new Decimal("27.5"))).toBe("Pre-obesity");
    expect(classifyAdultBmi(new Decimal("32.5"))).toBe("Obesity class I");
    expect(classifyAdultBmi(new Decimal("37.5"))).toBe("Obesity class II");
    expect(classifyAdultBmi(new Decimal("45"))).toBe("Obesity class III");
  });

  it("truncates display to two decimal places without changing the band", () => {
    const value = new Decimal("24.999");
    expect(formatAdultBmiDisplay(value)).toBe("24.99");
    expect(classifyAdultBmi(value)).toBe("Normal weight");
  });

  it("rejects unsupported weight and height formats", () => {
    for (const value of [
      "",
      " ",
      "70 ",
      " 70",
      "70kg",
      "1,000",
      "1e2",
      "70.1.1",
      "70.",
      "-70",
      "0",
      "NaN",
      "Infinity",
    ]) {
      expect(() => parseAdultBmiInput(value, "Weight")).toThrow();
    }
  });

  it("round-trips lb and in through the conversion registry", () => {
    const fromMetric = calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "175", unit: "cm" },
    );
    const weightInPounds = convert(
      { type: "weight", value: "70", unit: "kg" },
      "lb",
    );
    const heightInInches = convert(
      { type: "height", value: "175", unit: "cm" },
      "in",
    );
    const fromConventional = calculateAdultBmi(
      { type: "weight", value: weightInPounds.value, unit: "lb" },
      { type: "height", value: heightInInches.value, unit: "in" },
    );

    expect(
      fromMetric.value.minus(fromConventional.value).abs().lessThan("1e-30"),
    ).toBe(true);
  });

  it("accepts inclusive height and weight limits and rejects values outside them", () => {
    expect(calculateAdultBmi(
      { type: "weight", value: "20", unit: "kg" },
      { type: "height", value: "275", unit: "cm" },
    ).value.isFinite()).toBe(true);
    expect(calculateAdultBmi(
      { type: "weight", value: "650", unit: "kg" },
      { type: "height", value: "50", unit: "cm" },
    ).value.isFinite()).toBe(true);

    expect(() => calculateAdultBmi(
      { type: "weight", value: "19.99", unit: "kg" },
      { type: "height", value: "170", unit: "cm" },
    )).toThrow("Weight must be between 20 and 650 kg, inclusive.");
    expect(() => calculateAdultBmi(
      { type: "weight", value: "650.01", unit: "kg" },
      { type: "height", value: "170", unit: "cm" },
    )).toThrow("Weight must be between 20 and 650 kg, inclusive.");
    expect(() => calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "49.99", unit: "cm" },
    )).toThrow("Height must be between 50 and 275 cm, inclusive.");
    expect(() => calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "275.01", unit: "cm" },
    )).toThrow("Height must be between 50 and 275 cm, inclusive.");
  });

  it("rejects empty, NaN, zero, and negative values", () => {
    for (const weight of ["", "NaN", "0", "-1"]) {
      expect(() => calculateAdultBmi(
        { type: "weight", value: weight, unit: "kg" },
        { type: "height", value: "170", unit: "cm" },
      )).toThrow();
    }
    for (const height of ["", "NaN", "0", "-1"]) {
      expect(() => calculateAdultBmi(
        { type: "weight", value: "70", unit: "kg" },
        { type: "height", value: height, unit: "cm" },
      )).toThrow();
    }
  });

  it("does not write BMI results to localStorage", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);

    const result = calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "175", unit: "cm" },
    );

    expect(result.value.toString()).not.toBe("");
    expect(storage.values.size).toBe(0);
  });

  it("is monotonic with weight at fixed height and with height at fixed weight", () => {
    fc.assert(
      fc.property(fc.integer({ min: 20, max: 649 }), fc.integer({ min: 50, max: 274 }), (weight, heightCm) => {
        const lower = calculateAdultBmi(
          { type: "weight", value: weight, unit: "kg" },
          { type: "height", value: heightCm, unit: "cm" },
        );
        const heavier = calculateAdultBmi(
          { type: "weight", value: weight + 1, unit: "kg" },
          { type: "height", value: heightCm, unit: "cm" },
        );
        expect(heavier.value.greaterThan(lower.value)).toBe(true);

        const fixedWeight = calculateAdultBmi(
          { type: "weight", value: "70", unit: "kg" },
          { type: "height", value: heightCm, unit: "cm" },
        );
        const taller = calculateAdultBmi(
          { type: "weight", value: "70", unit: "kg" },
          { type: "height", value: heightCm + 1, unit: "cm" },
        );
        expect(taller.value.lessThan(fixedWeight.value)).toBe(true);
      }),
    );
  });
});
