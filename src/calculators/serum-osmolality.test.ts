import Decimal from "decimal.js";
import * as fc from "fast-check";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  calculateSerumOsmolality,
  formatSerumOsmolalityDecimal,
  type SerumOsmolalityInput,
} from "../engine/serumOsmolality";
import { serumOsmolalityMessages } from "../engine/serumOsmolalityMessages";
import { calculatorDefinitions } from "../registry/calculatorCatalog";
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";
import clinicalSources from "../../register/clinical-sources.json" with { type: "json" };
import { InformationScreen } from "../ui/InformationScreen";
import {
  SerumOsmolalityInlineError,
  SerumOsmolalityResultPanel,
} from "../ui/SerumOsmolalityCalculatorForm";
import { CalculatorScreen } from "../ui/CalculatorScreen";
import definitionJson from "./serum-osmolality.json" with { type: "json" };

const standardInput: SerumOsmolalityInput = {
  sodium: "140",
  glucose: "90",
  bun: "14",
  measuredOsmolality: "",
};

function calculate(input: Partial<SerumOsmolalityInput> = {}) {
  return calculateSerumOsmolality({ ...standardInput, ...input });
}

function calculateValid(input: Partial<SerumOsmolalityInput> = {}) {
  const result = calculate(input);
  if (result.kind !== "valid") {
    throw new Error("Expected valid serum osmolality inputs.");
  }
  return result;
}

function renderResult(input: Partial<SerumOsmolalityInput> = {}): string {
  return renderToStaticMarkup(
    createElement(SerumOsmolalityResultPanel, { result: calculateValid(input) }),
  );
}

describe("serum osmolality calculation", () => {
  it.each([
    ["140", "90", "14", "290.0", "within"],
    ["135", "180", "28", "290.0", "within"],
    ["120", "90", "14", "250.0", "below"],
    ["160", "90", "14", "330.0", "above"],
  ] as const)(
    "calculates sodium %s, glucose %s, BUN %s as %s",
    (sodium, glucose, bun, expected, status) => {
      const result = calculate({ sodium, glucose, bun });
      expect(result.kind).toBe("valid");
      if (result.kind === "valid") {
        expect(formatSerumOsmolalityDecimal(result.calculatedOsmolality)).toBe(
          expected,
        );
        expect(result.rangeStatus).toBe(status);
      }
    },
  );

  it.each([
    ["132.5", "275.0", "within"],
    ["142.5", "295.0", "within"],
  ] as const)(
    "includes calculated osmolality %s at the usual range boundary",
    (sodium, expected, status) => {
      const result = calculate({ sodium });
      expect(result.kind).toBe("valid");
      if (result.kind === "valid") {
        expect(formatSerumOsmolalityDecimal(result.calculatedOsmolality)).toBe(
          expected,
        );
        expect(result.rangeStatus).toBe(status);
      }
    },
  );

  it.each([
    ["sodium", "100"],
    ["sodium", "180"],
    ["glucose", "20"],
    ["glucose", "1000"],
    ["bun", "2"],
    ["bun", "200"],
  ] as const)("accepts %s at boundary %s", (field, value) => {
    const result = calculate({ [field]: value });
    expect(result.kind).toBe("valid");
  });

  it.each(["200", "400"])(
    "calculates an osmolal gap when measured osmolality is at boundary %s",
    (measuredOsmolality) => {
      const result = calculate({ measuredOsmolality });
      expect(result.kind).toBe("valid");
      if (result.kind === "valid") {
        expect(result.measuredOsmolality).toBeDefined();
        expect(result.osmolalGap).toBeDefined();
        if (
          result.measuredOsmolality !== undefined &&
          result.osmolalGap !== undefined
        ) {
          expect(result.measuredOsmolality.toString()).toBe(measuredOsmolality);
          expect(result.osmolalGap.toString()).toBe(
            new Decimal(measuredOsmolality).minus(290).toString(),
          );
        }
      }
    },
  );

  it("calculates 290.0 mOsm/kg and a 10.0 mOsm/kg gap", () => {
    const result = calculate({ measuredOsmolality: "300" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(formatSerumOsmolalityDecimal(result.calculatedOsmolality)).toBe(
        "290.0",
      );
      expect(result.osmolalGap).toBeDefined();
      if (result.osmolalGap !== undefined) {
        expect(formatSerumOsmolalityDecimal(result.osmolalGap)).toBe("10.0");
      }
    }
  });

  it("does not calculate an osmolal gap when measured osmolality is blank", () => {
    const result = calculate();
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.calculatedOsmolality.toString()).toBe("290");
      expect(result).not.toHaveProperty("osmolalGap");
      expect(result).not.toHaveProperty("measuredOsmolality");
    }
  });

  it("keeps the calculated value for invalid measured osmolality and reports an inline error", () => {
    const result = calculate({ measuredOsmolality: "401" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.calculatedOsmolality.toString()).toBe("290");
      expect(result).not.toHaveProperty("osmolalGap");
      const markup = renderToStaticMarkup(
        createElement(SerumOsmolalityInlineError, {
          fieldId: "measured-osmolality-error",
          error: result.fieldErrors.measuredOsmolality,
        }),
      );
      expect(markup).toContain('role="alert"');
      expect(markup).toContain("200 to 400 mOsm/kg");
    }
  });

  it.each([
    [{ sodium: "" }, "sodium"],
    [{ glucose: "" }, "glucose"],
    [{ bun: "" }, "bun"],
    [{ sodium: "99" }, "sodium"],
    [{ sodium: "181" }, "sodium"],
    [{ glucose: "19" }, "glucose"],
    [{ glucose: "1001" }, "glucose"],
    [{ bun: "1" }, "bun"],
    [{ bun: "201" }, "bun"],
  ] as const)("returns no result for invalid required inputs", (input, field) => {
    const result = calculate(input);
    expect(result.kind).toBe("invalid-required-input");
    if (result.kind === "invalid-required-input") {
      expect(result.fieldErrors[field]).toBeDefined();
    }
  });

  it("retains the calculated osmolality and errors when optional measured osmolality is malformed", () => {
    const result = calculate({ measuredOsmolality: "not-a-number" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.calculatedOsmolality.toString()).toBe("290");
      expect(result.fieldErrors.measuredOsmolality).toBeDefined();
      expect(result).not.toHaveProperty("osmolalGap");
      const markup = renderToStaticMarkup(
        createElement(
          Fragment,
          null,
          createElement(SerumOsmolalityResultPanel, { result }),
          createElement(SerumOsmolalityInlineError, {
            fieldId: "measured-osmolality-error",
            error: result.fieldErrors.measuredOsmolality,
          }),
        ),
      );
      expect(markup).toContain("Calculated osmolality:");
      expect(markup).toContain("role=\"alert\"");
      expect(markup).not.toContain("Osmolal gap:");
    }
  });

  it("keeps the gap equal to measured minus calculated and absent when unmeasured", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 1800 }),
        fc.integer({ min: 200, max: 10000 }),
        fc.integer({ min: 20, max: 2000 }),
        fc.option(fc.integer({ min: 2000, max: 4000 }), { nil: undefined }),
        (sodiumTenth, glucoseTenth, bunTenth, measuredTenth) => {
          const input: SerumOsmolalityInput = {
            sodium: new Decimal(sodiumTenth).div(10).toString(),
            glucose: new Decimal(glucoseTenth).div(10).toString(),
            bun: new Decimal(bunTenth).div(10).toString(),
            measuredOsmolality:
              measuredTenth === undefined
                ? ""
                : new Decimal(measuredTenth).div(10).toString(),
          };
          const result = calculateSerumOsmolality(input);
          expect(result.kind).toBe("valid");
          if (result.kind !== "valid") {
            return;
          }
          if (measuredTenth === undefined) {
            expect(result).not.toHaveProperty("osmolalGap");
            expect(result).not.toHaveProperty("measuredOsmolality");
          } else {
            expect(result.osmolalGap?.equals(
              result.measuredOsmolality.minus(result.calculatedOsmolality),
            )).toBe(true);
          }
        },
      ),
    );
  });
});

describe("serum osmolality definition and UI", () => {
  it("enables the calculator after approved source and reviewer sign-off", () => {
    const definition = validateCalculatorDefinition(
      definitionJson,
      "src/calculators/serum-osmolality.json",
    );
    expect(definition.id).toBe("serum-osmolality");
    expect(definition.status).toBe("enabled");
    expect(definition.reviewer).toEqual({
      name: "Dr. Mehrab Hossain Khan",
      signedOff: true,
      signedOffAt: "2026-12-20",
    });
    expect(definition.sources.every(({ verified }) => verified)).toBe(true);
    expect(
      calculatorDefinitions.find(({ id }) => id === "serum-osmolality")?.status,
    ).toBe("enabled");
  });

  it("renders labelled inputs, range messaging, and no unit selector", () => {
    const definition = validateCalculatorDefinition(
      definitionJson,
      "src/calculators/serum-osmolality.json",
    );
    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain("Sodium (mmol/L)");
    expect(markup).toContain("Glucose (mg/dL)");
    expect(markup).toContain("BUN (mg/dL)");
    expect(markup).toContain("Measured osmolality (mOsm/kg)");
    expect(markup).not.toContain("Select a unit");
    expect(markup).toContain("Calculate serum osmolality");
    expect(markup).toContain("Reset");
    const resultMarkup = renderResult();
    expect(resultMarkup).toContain("Calculated osmolality:");
    expect(resultMarkup).toContain("290.0 mOsm/kg");
    expect(resultMarkup).toContain("275–295 mOsm/kg");
    expect(resultMarkup).toContain("Within the usual reference range");
    for (const note of serumOsmolalityMessages.safetyNotes) {
      expect(resultMarkup).toContain(note);
    }
    expect(resultMarkup).toContain(
      "The usual reference range is 275–295 mOsm/kg. The reporting laboratory&#x27;s reference range should take precedence.",
    );
    expect(resultMarkup).not.toContain("Osmolal gap:");
    expect(resultMarkup).not.toContain(
      "Interpret the osmolal gap with the laboratory&#x27;s method and reference range.",
    );
    expect(serumOsmolalityMessages.safetyNotes).toEqual([
      "This tool calculates serum osmolality from routine laboratory values. It does not establish a diagnosis or guide treatment.",
      "A normal calculated osmolality does not exclude an unmeasured osmole.",
      "Clinical inputs are temporary and are not stored.",
    ]);
  });

  it("shows the gap and its safety sentence only when measured osmolality is present", () => {
    const markup = renderResult({ measuredOsmolality: "300" });
    expect(markup).toContain("Osmolal gap:");
    expect(markup).toContain("10.0 mOsm/kg");
    expect(markup).toContain(
      "Interpret the osmolal gap with the laboratory&#x27;s method and reference range.",
    );
    expect(markup.indexOf("Calculated osmolality:")).toBeLessThan(
      markup.indexOf("Usual reference range:"),
    );
    expect(markup.indexOf("Usual reference range:")).toBeLessThan(
      markup.indexOf("Within the usual reference range"),
    );
    expect(markup.indexOf("Within the usual reference range")).toBeLessThan(
      markup.indexOf("Osmolal gap:"),
    );
  });

  it("renders the approved source-and-review record on Information", () => {
    const definition = validateCalculatorDefinition(
      definitionJson,
      "src/calculators/serum-osmolality.json",
    );
    const markup = renderToStaticMarkup(
      createElement(InformationScreen, { calculators: [definition] }),
    );
    expect(markup).toContain("Review record: Serum Osmolality");
    expect(markup).toContain("Calculator version: 1.0.0");
    expect(markup).toContain("Reviewer: Dr. Mehrab Hossain Khan");
    expect(markup).toContain("Review date: 2026-12-20");
    expect(markup).toContain("Review status: approved");
    expect(markup).toContain("Adult calculated serum osmolality with optional osmolal gap.");
    expect(markup).toContain(
      "Calculated osmolality = (2 × sodium) + (glucose ÷ 18) + (BUN ÷ 2.8).",
    );
    expect(markup).toContain("275–295 mOsm/kg");
    expect(markup).toContain(
      "The reporting laboratory&#x27;s reference range takes precedence.",
    );
    const reviewRecord = clinicalSources.find(
      (source) => source.id === "serum-osmolality-review",
    );
    expect(reviewRecord?.scopeReviewed).toBe(
      "Formula, units, usual reference range, optional osmolal gap, safety copy, validation, and no-storage behaviour.",
    );
  });

  it("does not persist, log, or send clinical inputs or results", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    const indexedDB = { open: vi.fn(), deleteDatabase: vi.fn() };
    const document = { cookie: "", createElement: vi.fn() };
    const location = { href: "https://example.test/" };
    const history = { pushState: vi.fn(), replaceState: vi.fn() };
    const navigator = { sendBeacon: vi.fn() };
    const fetch = vi.fn();
    const analytics = vi.fn();
    const fileExport = vi.fn();
    const consoleSpies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
    ];
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    vi.stubGlobal("indexedDB", indexedDB);
    vi.stubGlobal("document", document);
    vi.stubGlobal("location", location);
    vi.stubGlobal("history", history);
    vi.stubGlobal("navigator", navigator);
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("analytics", analytics);
    vi.stubGlobal("Blob", fileExport);
    try {
      expect(renderResult({ measuredOsmolality: "300" })).toContain(
        "10.0 mOsm/kg",
      );
      expect(storage.values.size).toBe(0);
      expect(indexedDB.open).not.toHaveBeenCalled();
      expect(indexedDB.deleteDatabase).not.toHaveBeenCalled();
      expect(document.cookie).toBe("");
      expect(document.createElement).not.toHaveBeenCalled();
      expect(location.href).toBe("https://example.test/");
      expect(history.pushState).not.toHaveBeenCalled();
      expect(history.replaceState).not.toHaveBeenCalled();
      expect(navigator.sendBeacon).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
      expect(analytics).not.toHaveBeenCalled();
      expect(fileExport).not.toHaveBeenCalled();
      for (const spy of consoleSpies) {
        expect(spy).not.toHaveBeenCalled();
      }
    } finally {
      vi.unstubAllGlobals();
      for (const spy of consoleSpies) {
        spy.mockRestore();
      }
    }
  });
});
