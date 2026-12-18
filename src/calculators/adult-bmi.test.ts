import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { calculateAdultBmi } from "../engine/adultBmi";

describe("adult BMI engine", () => {
  it("calculates BMI from canonical kg and metre inputs", () => {
    const result = calculateAdultBmi(
      { type: "weight", value: "70", unit: "kg" },
      { type: "height", value: "1.75", unit: "m" },
    );

    expect(
      result
        .minus("22.857142857142857142857142857142857142857")
        .abs()
        .lessThan("1e-30"),
    ).toBe(true);
  });

  it("is invariant when weight and height are scaled by matching factors", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 1, max: 300_000 }),
        (weightHundredths, heightMillimetres) => {
          const weight = new Decimal(weightHundredths).div(100);
          const height = new Decimal(heightMillimetres).div(1000);
          const base = calculateAdultBmi(
            { type: "weight", value: weight, unit: "kg" },
            { type: "height", value: height, unit: "m" },
          );
          const scaled = calculateAdultBmi(
            { type: "weight", value: weight.times(4), unit: "kg" },
            { type: "height", value: height.times(2), unit: "m" },
          );

          expect(scaled.minus(base).abs().lessThan("1e-30")).toBe(true);
        },
      ),
    );
  });

  it("rejects zero or negative weight and height", () => {
    expect(() =>
      calculateAdultBmi(
        { type: "weight", value: "0", unit: "kg" },
        { type: "height", value: "1.7", unit: "m" },
      ),
    ).toThrow("Weight must be greater than zero.");
    expect(() =>
      calculateAdultBmi(
        { type: "weight", value: "70", unit: "kg" },
        { type: "height", value: "0", unit: "m" },
      ),
    ).toThrow("Height must be greater than zero.");
  });
});
