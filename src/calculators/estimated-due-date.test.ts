import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { calculatorDefinitions } from "../registry/calculatorCatalog";
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";
import {
  releaseGateFailures,
  type RegisteredReviewerSignoff,
} from "../registry/releaseGate";
import reviewerSignoffs from "../../register/reviewer-signoffs.json" with { type: "json" };
import eddDefinition from "./estimated-due-date.json" with { type: "json" };
import { CalculatorScreen } from "../ui/CalculatorScreen";
import { calculateEstimatedDueDate } from "../engine/estimatedDueDate";

describe("LMP-based estimated due date", () => {
  it("calculates standard and adjusted due dates in calendar days", () => {
    expect(
      calculateEstimatedDueDate("2026-01-10", "28", "2026-12-31").eddISO,
    ).toBe("2026-10-17");
    const adjusted = calculateEstimatedDueDate(
      "2026-01-10",
      "35",
      "2026-12-31",
    );
    expect(adjusted.eddISO).toBe("2026-10-24");
    expect(adjusted.adjustmentDays).toBe(7);
    expect(adjusted.eddWritten).toBe("24 October 2026");
  });

  it("handles leap-year input", () => {
    expect(
      calculateEstimatedDueDate("2024-01-01", "28", "2026-12-31").eddISO,
    ).toBe("2024-10-07");
  });

  it("accepts cycle lengths 21 and 35 and rejects values outside the range", () => {
    expect(() =>
      calculateEstimatedDueDate("2026-01-10", "21", "2026-12-31"),
    ).not.toThrow();
    expect(() =>
      calculateEstimatedDueDate("2026-01-10", "35", "2026-12-31"),
    ).not.toThrow();
    for (const cycleLength of ["20", "36"]) {
      expect(() =>
        calculateEstimatedDueDate("2026-01-10", cycleLength, "2026-12-31"),
      ).toThrow("Cycle length must be between 21 and 35 days, inclusive.");
    }
  });

  it("uses and reports the assumed 28-day cycle when cycle length is blank", () => {
    const result = calculateEstimatedDueDate("2026-01-10", "", "2026-12-31");
    expect(result.eddISO).toBe("2026-10-17");
    expect(result.cycleLengthUsed).toBe(28);
    expect(result.assumed28DayCycle).toBe(true);
  });

  it("rejects future, partial, and invalid calendar dates", () => {
    expect(() =>
      calculateEstimatedDueDate("2026-01-02", "", "2026-01-01"),
    ).toThrow("LMP cannot be in the future.");
    for (const lmp of ["2026-02-30", "2026-2-03", "2026-02", "not-a-date"]) {
      expect(() =>
        calculateEstimatedDueDate(lmp, "", "2026-12-31"),
      ).toThrow();
    }
  });

  it("does not shift calendar dates across daylight-saving transitions", () => {
    expect(
      calculateEstimatedDueDate("2026-03-08", "28", "2026-12-31").eddISO,
    ).toBe("2026-12-13");
  });

  it("validates the definition and exposes only the LMP method", () => {
    const definition = validateCalculatorDefinition(
      eddDefinition,
      "src/calculators/estimated-due-date.json",
    );
    expect(definition.status).toBe("enabled");

    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain("Estimated date of delivery (EDD)");
    expect(markup).toContain("Naegele&#x27;s rule (LMP method)");
    expect(markup).toContain('type="date"');
    expect(markup).toContain("Assumed 28-day cycle.");
    expect(markup).not.toContain("280-day method");
    expect(markup).not.toContain("gestational age");
    expect(markup).toContain("EDD is an estimate. Confirm with ultrasound");
  });

  it("passes the release gate with the EDD reviewer record", () => {
    const definition = validateCalculatorDefinition(
      eddDefinition,
      "src/calculators/estimated-due-date.json",
    );
    const signoffs: RegisteredReviewerSignoff[] = reviewerSignoffs.map(
      ({ calculatorId, reviewerName, signedOffAt }) => ({
        calculatorId,
        reviewerName,
        signedOffAt,
      }),
    );
    expect(releaseGateFailures(definition, () => true, signoffs)).toEqual([]);
    expect(
      releaseGateFailures(
        definition,
        () => true,
        signoffs.filter((signoff) => signoff.calculatorId !== "estimated-due-date"),
      ),
    ).toContain("requires a matching named reviewer sign-off in the register");
  });

  it("does not write clinical dates or results to localStorage", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);
    const result = calculateEstimatedDueDate("2026-01-10", "", "2026-12-31");
    expect(result.eddISO).toBe("2026-10-17");
    expect(storage.values.size).toBe(0);
  });

  it("does not alter the already-enabled calculators", () => {
    expect(
      calculatorDefinitions
        .filter((calculator) => calculator.status === "enabled")
        .map((calculator) => calculator.id)
        .sort(),
    ).toEqual([
      "adult-bmi",
      "ckd-epi-2021-egfrcr",
      "estimated-average-glucose",
      "estimated-due-date",
    ]);
  });
});
