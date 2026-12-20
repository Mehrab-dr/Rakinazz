import * as fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { calculateAdultGcs } from "../engine/adultGcs";
import { calculatorDefinitions } from "../registry/calculatorCatalog";
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";
import { CalculatorScreen } from "../ui/CalculatorScreen";
import { InformationScreen } from "../ui/InformationScreen";
import gcsDefinition from "./adult-gcs.json" with { type: "json" };
import clinicalSources from "../../register/clinical-sources.json" with { type: "json" };

describe("adult GCS calculation", () => {
  it.each([
    ["4", 4],
    ["3", 3],
    ["2", 2],
    ["1", 1],
  ])("calculates eye opening option %s", (option, expected) => {
    expect(
      calculateAdultGcs({
        eyeOpening: option,
        verbalResponse: "1",
        motorResponse: "1",
      })?.eyeOpening,
    ).toBe(expected);
  });

  it.each([
    ["5", 5],
    ["4", 4],
    ["3", 3],
    ["2", 2],
    ["1", 1],
  ])("calculates verbal response option %s", (option, expected) => {
    expect(
      calculateAdultGcs({
        eyeOpening: "1",
        verbalResponse: option,
        motorResponse: "1",
      })?.verbalResponse,
    ).toBe(expected);
  });

  it.each([
    ["6", 6],
    ["5", 5],
    ["4", 4],
    ["3", 3],
    ["2", 2],
    ["1", 1],
  ])("calculates motor response option %s", (option, expected) => {
    expect(
      calculateAdultGcs({
        eyeOpening: "1",
        verbalResponse: "1",
        motorResponse: option,
      })?.motorResponse,
    ).toBe(expected);
  });

  it("calculates minimum and maximum totals", () => {
    expect(
      calculateAdultGcs({
        eyeOpening: "1",
        verbalResponse: "1",
        motorResponse: "1",
      })?.total,
    ).toBe(3);
    expect(
      calculateAdultGcs({
        eyeOpening: "4",
        verbalResponse: "5",
        motorResponse: "6",
      })?.total,
    ).toBe(15);
  });

  it.each([
    { eyeOpening: "", verbalResponse: "1", motorResponse: "1" },
    { eyeOpening: "1", verbalResponse: "", motorResponse: "1" },
    { eyeOpening: "1", verbalResponse: "1", motorResponse: "" },
  ])("returns no result for incomplete selections", (input) => {
    expect(calculateAdultGcs(input)).toBeUndefined();
  });

  it("always sums the selections and remains between 3 and 15", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("1", "2", "3", "4"),
        fc.constantFrom("1", "2", "3", "4", "5"),
        fc.constantFrom("1", "2", "3", "4", "5", "6"),
        (eyeOpening, verbalResponse, motorResponse) => {
          const result = calculateAdultGcs({
            eyeOpening,
            verbalResponse,
            motorResponse,
          });
          expect(result).toBeDefined();
          if (!result) {
            return;
          }
          expect(result.total).toBe(
            result.eyeOpening + result.verbalResponse + result.motorResponse,
          );
          expect(result.total).toBeGreaterThanOrEqual(3);
          expect(result.total).toBeLessThanOrEqual(15);
        },
      ),
    );
  });

  it("rejects values outside the defined response options", () => {
    for (const eyeOpening of ["5", "toString"]) {
      expect(() =>
        calculateAdultGcs({
          eyeOpening,
          verbalResponse: "1",
          motorResponse: "1",
        }),
      ).toThrow("Select a valid eye opening option.");
    }
  });
});

describe("adult GCS definition, screen, and source record", () => {
  it("is registered as disabled and requires all three selections", () => {
    const definition = validateCalculatorDefinition(
      gcsDefinition,
      "src/calculators/adult-gcs.json",
    );
    expect(definition.id).toBe("adult-gcs");
    expect(definition.status).toBe("disabled");
    expect(definition.disabledReason).toBeTruthy();
    expect(definition.inputs).toMatchObject([
      {
        id: "eye-opening",
        kind: "choice",
        label: "Eye opening (E)",
        options: [
          { value: "4", label: "4 — Spontaneous" },
          { value: "3", label: "3 — To speech" },
          { value: "2", label: "2 — To pain" },
          { value: "1", label: "1 — None" },
        ],
      },
      {
        id: "verbal-response",
        kind: "choice",
        label: "Verbal response (V)",
        options: [
          { value: "5", label: "5 — Oriented" },
          { value: "4", label: "4 — Confused" },
          { value: "3", label: "3 — Inappropriate words" },
          { value: "2", label: "2 — Incomprehensible sounds" },
          { value: "1", label: "1 — None" },
        ],
      },
      {
        id: "motor-response",
        kind: "choice",
        label: "Motor response (M)",
        options: [
          { value: "6", label: "6 — Obeys commands" },
          { value: "5", label: "5 — Localizes to pain" },
          { value: "4", label: "4 — Normal flexion / withdrawal" },
          { value: "3", label: "3 — Abnormal flexion" },
          { value: "2", label: "2 — Extension" },
          { value: "1", label: "1 — None" },
        ],
      },
    ]);

    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain("Eye opening (E)");
    expect(markup).toContain("Verbal response (V)");
    expect(markup).toContain("Motor response (M)");
    expect(markup).toContain("required");
    expect(markup).not.toContain("severity");
    expect(markup).not.toContain("mortality");
    expect(markup).not.toContain("intubat");
    expect(markup).not.toContain("Total:");
  });

  it("keeps GCS disabled in the application calculator catalog", () => {
    expect(
      calculatorDefinitions.find(({ id }) => id === "adult-gcs")?.status,
    ).toBe("disabled");
  });

  it("shows the full citation and approved reviewer fields on Information", () => {
    const definition = validateCalculatorDefinition(
      gcsDefinition,
      "src/calculators/adult-gcs.json",
    );
    const source = clinicalSources.find(
      ({ id }) => id === "adult-gcs-1974",
    );
    expect(source).toMatchObject({
      calculatorId: "adult-gcs",
      citation:
        "Teasdale G, Jennett B. Assessment of coma and impaired consciousness: a practical scale. Lancet. 1974;2(7872):81-84.",
      reviewerName: "Dr. Mehrab Hossain Khan",
      reviewerDate: "2026-12-20",
      reviewStatus: "approved",
    });

    const markup = renderToStaticMarkup(
      createElement(InformationScreen, { calculators: [definition] }),
    );
    expect(markup).toContain("Teasdale G, Jennett B.");
    expect(markup).toContain("10.1016/S0140-6736(74)91639-0");
    expect(markup).toContain("Reviewer: Dr. Mehrab Hossain Khan");
    expect(markup).toContain("Review date: 2026-12-20");
    expect(markup).toContain("Review status: approved");
  });

  it("does not persist GCS inputs or results", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    try {
      const result = calculateAdultGcs({
        eyeOpening: "4",
        verbalResponse: "5",
        motorResponse: "6",
      });
      expect(result?.total).toBe(15);
      expect(storage.values.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
