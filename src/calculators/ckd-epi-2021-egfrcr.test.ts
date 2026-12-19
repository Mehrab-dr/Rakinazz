import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CalculatorScreen } from "../ui/CalculatorScreen";
import {
  calculateCkdEpi2021EgrCr,
  formatEstimatedGfr,
  parseCkdEpiAge,
  parseCkdEpiCreatinine,
} from "../engine/ckdEpi2021";
import { convert } from "../registry/unitRegistry";
import ckdEpiDefinition from "./ckd-epi-2021-egfrcr.json" with { type: "json" };
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";

describe("CKD-EPI 2021 eGFRcr engine", () => {
  it("calculates worked examples for both sex coefficients and both creatinine units", () => {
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
    const femaleUmol = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "61.88", unit: "umol/L" },
      age: { type: "age", value: "40", unit: "year" },
      sex: "female",
    });

    expect(female.value.minus("112.05430680").abs().lessThan("1e-8")).toBe(true);
    expect(male.value.minus("110.72559960").abs().lessThan("1e-8")).toBe(true);
    expect(femaleUmol.value.minus(female.value).abs().lessThan("1e-30")).toBe(true);
    expect(female.unit).toBe("mL/min/1.73 m²");
    expect(male.unit).toBe("mL/min/1.73 m²");
    expect(formatEstimatedGfr(female.value)).toBe("112");
    expect(formatEstimatedGfr(male.value)).toBe("110");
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

  it("round-trips both creatinine units through the central conversion registry", () => {
    const converted = convert(
      { type: "creatinine", value: "1.25", unit: "mg/dL" },
      "umol/L",
    );
    expect(converted.value.toString()).toBe("110.5");
    expect(convert(converted, "mg/dL").value.toString()).toBe("1.25");
  });

  it("decreases as serum creatinine increases within the valid range", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 1500 }),
        fc.integer({ min: 1, max: 500 }),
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

  it("accepts inclusive age and creatinine limits and rejects values outside", () => {
    for (const age of ["18", "120"]) {
      expect(() =>
        calculateCkdEpi2021EgrCr({
          creatinine: { type: "creatinine", value: "1", unit: "mg/dL" },
          age: { type: "age", value: age, unit: "year" },
          sex: "male",
        }),
      ).not.toThrow();
    }
    for (const [age, message] of [
      ["17", "Age must be between 18 and 120 years, inclusive."],
      ["121", "Age must be between 18 and 120 years, inclusive."],
    ]) {
      expect(() =>
        calculateCkdEpi2021EgrCr({
          creatinine: { type: "creatinine", value: "1", unit: "mg/dL" },
          age: { type: "age", value: age, unit: "year" },
          sex: "male",
        }),
      ).toThrow(message);
    }

    for (const creatinine of ["0.1", "20.0"]) {
      expect(() =>
        calculateCkdEpi2021EgrCr({
          creatinine: { type: "creatinine", value: creatinine, unit: "mg/dL" },
          age: { type: "age", value: "40", unit: "year" },
          sex: "male",
        }),
      ).not.toThrow();
    }
    for (const creatinine of ["0.09", "20.1"]) {
      expect(() =>
        calculateCkdEpi2021EgrCr({
          creatinine: { type: "creatinine", value: creatinine, unit: "mg/dL" },
          age: { type: "age", value: "40", unit: "year" },
          sex: "male",
        }),
      ).toThrow("Serum creatinine must be between 0.1 and 20.0 mg/dL, inclusive.");
    }
  });

  it("parses age as an integer and rejects unsupported creatinine formats", () => {
    for (const value of ["", "17", "121", "18.0", "1e2", " 18", "18 "]) {
      expect(() => parseCkdEpiAge(value)).toThrow();
    }
    expect(parseCkdEpiAge("18").toString()).toBe("18");
    expect(parseCkdEpiAge("120").toString()).toBe("120");

    for (const value of [
      "",
      "0",
      "-1",
      "1,000",
      "1 0",
      "1e0",
      "1mg/dL",
      "1.2.3",
      "1.",
      "NaN",
    ]) {
      expect(() => parseCkdEpiCreatinine(value)).toThrow();
    }
  });

  it("rejects missing and invalid explicit creatinine units", () => {
    expect(() =>
      calculateCkdEpi2021EgrCr({
        creatinine: { type: "creatinine", value: "1", unit: "mg/dL" },
        age: { type: "age", value: "40", unit: "year" },
        sex: "male",
      }),
    ).not.toThrow();
    expect(() =>
      calculateCkdEpi2021EgrCr({
        creatinine: { type: "creatinine", value: "1", unit: "umol/L" },
        age: { type: "age", value: "40", unit: "year" },
        sex: "male",
      }),
    ).toThrow("Serum creatinine must be between 0.1 and 20.0 mg/dL, inclusive.");
  });

  it("validates the CKD-EPI definition against the Ajv schema", () => {
    const definition = validateCalculatorDefinition(
      ckdEpiDefinition,
      "src/calculators/ckd-epi-2021-egfrcr.json",
    );
    expect(definition.status).toBe("enabled");

    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain("Adult use only");
    expect(markup).toContain("staging requires persistence and albuminuria assessment");
    expect(markup).toContain('id="creatinine-unit" required=""');
    expect(markup).not.toContain("New Creatinine- and Cystatin C");
  });

  it("accepts exact creatinine boundaries in micromol/L", () => {
    for (const creatinine of ["8.84", "1768"]) {
      expect(() =>
        calculateCkdEpi2021EgrCr({
          creatinine: { type: "creatinine", value: creatinine, unit: "umol/L" },
          age: { type: "age", value: "40", unit: "year" },
          sex: "female",
        }),
      ).not.toThrow();
    }
  });

  it("does not write clinical values or results to localStorage", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);

    const result = calculateCkdEpi2021EgrCr({
      creatinine: { type: "creatinine", value: "1.2", unit: "mg/dL" },
      age: { type: "age", value: "45", unit: "year" },
      sex: "female",
    });

    expect(result.value.isFinite()).toBe(true);
    expect(storage.values.size).toBe(0);
  });
});
