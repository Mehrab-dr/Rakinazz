import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { calculateCkdEpi2021EgrCr } from "../engine/ckdEpi2021";

describe("CKD-EPI 2021 eGFRcr engine", () => {
  it("calculates the female and male equation branches", () => {
    const female = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "0.7", unit: "mg/dL" },
      age: { type: "age", value: "40", unit: "year" },
      sex: "female",
    });
    const male = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "0.9", unit: "mg/dL" },
      age: { type: "age", value: "40", unit: "year" },
      sex: "male",
    });

    expect(female.value.minus("112.05430680").abs().lessThan("1e-8")).toBe(true);
    expect(male.value.minus("110.72559960").abs().lessThan("1e-8")).toBe(true);
    expect(female.unit).toBe("mL/min/1.73 m²");
    expect(male.unit).toBe("mL/min/1.73 m²");
  });

  it("is invariant to creatinine unit when the canonical value is equivalent", () => {
    const fromMgDl = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "0.9", unit: "mg/dL" },
      age: { type: "age", value: "40", unit: "year" },
      sex: "male",
    });
    const fromUmolL = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "79.56", unit: "umol/L" },
      age: { type: "age", value: "40", unit: "year" },
      sex: "male",
    });

    expect(
      fromMgDl.value.minus(fromUmolL.value).abs().lessThan("1e-30"),
    ).toBe(true);
  });

  it("decreases as serum creatinine increases", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 18, max: 120 }),
        (lowerHundredths, incrementHundredths, ageYears) => {
          const lower = new Decimal(lowerHundredths).div(100);
          const higher = lower.plus(new Decimal(incrementHundredths).div(100));
          const lowerResult = calculateCkdEpi2021EgrCr({
            creatinine: { type: "creatinine", value: lower, unit: "mg/dL" },
            age: { type: "age", value: ageYears, unit: "year" },
            sex: "female",
          });
          const higherResult = calculateCkdEpi2021EgrCr({
            creatinine: { type: "creatinine", value: higher, unit: "mg/dL" },
            age: { type: "age", value: ageYears, unit: "year" },
            sex: "female",
          });

          expect(higherResult.value.lessThan(lowerResult.value)).toBe(true);
        },
      ),
    );
  });

  it("rejects pediatric age and non-positive creatinine", () => {
    expect(() =>
      calculateCkdEpi2021EgrCr({
        creatinine: { type: "creatinine", value: "1", unit: "mg/dL" },
        age: { type: "age", value: "17", unit: "year" },
        sex: "male",
      }),
    ).toThrow("CKD-EPI 2021 eGFRcr is for adults aged 18 years or older.");
    expect(() =>
      calculateCkdEpi2021EgrCr({
        creatinine: { type: "creatinine", value: "0", unit: "mg/dL" },
        age: { type: "age", value: "40", unit: "year" },
        sex: "male",
      }),
    ).toThrow("Serum creatinine must be greater than zero.");
  });
});
