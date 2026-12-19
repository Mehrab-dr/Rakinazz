import Decimal from "decimal.js";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CalculatorScreen } from "../ui/CalculatorScreen";
import {
  calculateEstimatedAverageGlucose,
  formatEstimatedAverageGlucose,
  parseEstimatedAverageGlucoseInput,
} from "../engine/estimatedAverageGlucose";
import { convert } from "../registry/unitRegistry";
import eAgDefinition from "./estimated-average-glucose.json" with { type: "json" };
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";

describe("estimated average glucose engine", () => {
  it.each([
    ["5.0", "96.8", "5.3"],
    ["6.0", "125.5", "6.9"],
    ["7.0", "154.2", "8.5"],
    ["8.0", "182.9", "10.1"],
  ])("calculates and truncates an HbA1c input to the expected eAG values", (
    hba1c,
    mgDl,
    mmolL,
  ) => {
    const result = calculateEstimatedAverageGlucose({
      type: "hba1cPercent",
      value: hba1c,
      unit: "%",
    });

    expect(formatEstimatedAverageGlucose(result.mgDl)).toBe(mgDl);
    expect(formatEstimatedAverageGlucose(result.mmolL)).toBe(mmolL);
    expect(result.hba1cPercent.equals(hba1c)).toBe(true);
  });

  it("round-trips HbA1c percent through the central conversion registry", () => {
    const canonical = convert(
      { type: "hba1cPercent", value: "7.0", unit: "%" },
      "%",
    );
    expect(canonical.value.toString()).toBe("7");
  });

  it("increases as HbA1c increases", () => {
    fc.assert(
      fc.property(fc.integer({ min: 40, max: 139 }), (tenths) => {
        const lower = calculateEstimatedAverageGlucose({
          type: "hba1cPercent",
          value: new Decimal(tenths).div(10),
          unit: "%",
        });
        const upper = calculateEstimatedAverageGlucose({
          type: "hba1cPercent",
          value: new Decimal(tenths + 1).div(10),
          unit: "%",
        });

        expect(upper.mgDl.greaterThan(lower.mgDl)).toBe(true);
      }),
    );
  });

  it("accepts inclusive HbA1c limits and rejects values outside", () => {
    for (const value of ["4.0", "14.0"]) {
      expect(() =>
        calculateEstimatedAverageGlucose({
          type: "hba1cPercent",
          value,
          unit: "%",
        }),
      ).not.toThrow();
    }
    for (const value of ["3.9", "14.1"]) {
      expect(() => parseEstimatedAverageGlucoseInput(value)).toThrow(
        "HbA1c must be between 4.0% and 14.0%, inclusive.",
      );
    }
  });

  it("rejects unsupported HbA1c input formats", () => {
    for (const value of [
      "",
      " ",
      "7 0",
      "7 ",
      " 7",
      "7%",
      "7,0",
      "7e0",
      "-7",
      "0",
      "NaN",
      "7.00",
      "7.1.2",
    ]) {
      expect(() => parseEstimatedAverageGlucoseInput(value)).toThrow();
    }
  });

  it("validates the eAG definition with Ajv and renders only method/safety information", () => {
    const definition = validateCalculatorDefinition(
      eAgDefinition,
      "src/calculators/estimated-average-glucose.json",
    );
    expect(definition.status).toBe("enabled");

    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain("not a measured average glucose");
    expect(markup).toContain("Interpret with the HbA1c result and clinical context.");
    expect(markup).toContain('id="hba1c-unit" required=""');
    expect(markup).not.toContain("Nathan DM");
  });

  it("does not write clinical values or results to localStorage", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);

    const result = calculateEstimatedAverageGlucose({
      type: "hba1cPercent",
      value: "7.0",
      unit: "%",
    });

    expect(result.mgDl.isFinite()).toBe(true);
    expect(storage.values.size).toBe(0);
  });
});
