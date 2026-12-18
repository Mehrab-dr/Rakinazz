import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { calculateEstimatedAverageGlucose } from "../engine/estimatedAverageGlucose";

describe("estimated average glucose engine", () => {
  it("calculates eAG from HbA1c and returns canonical glucose units", () => {
    const result = calculateEstimatedAverageGlucose({
      type: "hba1c",
      value: "7",
      unit: "%",
    });

    expect(result.conventional.value.toString()).toBe("154.2");
    expect(result.conventional.unit).toBe("mg/dL");
    expect(result.canonical.value.toString()).toBe("8.5581");
    expect(result.canonical.unit).toBe("mmol/L");
  });

  it("accepts HbA1c in canonical mmol/mol", () => {
    const result = calculateEstimatedAverageGlucose({
      type: "hba1c",
      value: "53.00565",
      unit: "mmol/mol",
    });

    expect(
      result.conventional.value.minus("154.2").abs().lessThan("1e-30"),
    ).toBe(true);
  });

  it("changes by 28.7 mg/dL per one percentage point", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), (hundredths) => {
        const lower = calculateEstimatedAverageGlucose({
          type: "hba1c",
          value: new Decimal(hundredths).div(100),
          unit: "%",
        });
        const upper = calculateEstimatedAverageGlucose({
          type: "hba1c",
          value: new Decimal(hundredths + 100).div(100),
          unit: "%",
        });

        expect(
          upper.conventional.value
            .minus(lower.conventional.value)
            .minus("28.7")
            .abs()
            .lessThan("1e-30"),
        ).toBe(true);
      }),
    );
  });

  it("rejects non-positive HbA1c", () => {
    expect(() =>
      calculateEstimatedAverageGlucose({
        type: "hba1c",
        value: "0",
        unit: "%",
      }),
    ).toThrow("HbA1c must be greater than zero.");
  });
});
