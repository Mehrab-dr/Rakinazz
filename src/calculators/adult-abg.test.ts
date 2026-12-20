import Decimal from "decimal.js";
import * as fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  calculateAdultAbg,
  calculateAnionGap,
  formatAdultAbgDecimal,
  type AdultAbgInput,
} from "../engine/adultAbg";
import { adultAbgMessages } from "../engine/adultAbgMessages";
import { calculatorDefinitions } from "../registry/calculatorCatalog";
import { validateCalculatorDefinition } from "../registry/calculatorDefinition";
import { AdultAbgResultPanel } from "../ui/AdultAbgCalculatorForm";
import { CalculatorScreen } from "../ui/CalculatorScreen";
import { InformationScreen } from "../ui/InformationScreen";
import abgDefinition from "./adult-abg.json" with { type: "json" };

const normalInput: AdultAbgInput = {
  pH: "7.40",
  paCO2: "40",
  hco3: "24",
  sodium: "",
  chloride: "",
  albumin: "",
};

function calculate(input: Partial<AdultAbgInput> = {}) {
  return calculateAdultAbg({ ...normalInput, ...input });
}

function renderResult(input: Partial<AdultAbgInput> = {}): string {
  const result = calculate(input);
  if (result.kind !== "valid") {
    throw new Error("Test input should produce a valid ABG result.");
  }
  return renderToStaticMarkup(
    createElement(AdultAbgResultPanel, { result }),
  );
}

function renderedText(text: string): string {
  return text.replaceAll("'", "&#x27;");
}

describe("adult ABG calculation", () => {
  it.each(["7.35", "7.45"])("treats pH %s as normal", (pH) => {
    const result = calculate({ pH });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.pHStatus).toBe("normal-pH");
      expect(result.primaryDisorder).toBe("none-detected");
    }
  });

  it.each(["35", "45"])("treats PaCO2 %s as normal", (paCO2) => {
    const result = calculate({ paCO2 });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.primaryDisorder).toBe("none-detected");
    }
  });

  it.each(["22", "26"])("treats HCO3 %s as normal", (hco3) => {
    const result = calculate({ hco3 });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.primaryDisorder).toBe("none-detected");
    }
  });

  it.each([
    ["7.30", "40", "20", "metabolic-acidosis"],
    ["7.25", "60", "26", "respiratory-acidosis"],
    ["7.50", "40", "30", "metabolic-alkalosis"],
    ["7.50", "30", "24", "respiratory-alkalosis"],
  ] as const)("classifies the primary disorder for %s/%s/%s", (
    pH,
    paCO2,
    hco3,
    expected,
  ) => {
    const result = calculate({ pH, paCO2, hco3 });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.primaryDisorder).toBe(expected);
    }
  });

  it("detects normal values and normal pH", () => {
    const result = calculate({ pH: "7.35", paCO2: "40", hco3: "24" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.pHStatus).toBe("normal-pH");
      expect(result.primaryDisorder).toBe("none-detected");
    }
  });

  it("marks normal pH with abnormal PaCO2 or HCO3 as mixed or compensated", () => {
    const result = calculate({ pH: "7.40", paCO2: "50" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.primaryDisorder).toBe("mixed-or-compensated");
    }
  });

  it.each([
    ["40", "20", "38", "within-expected"],
    ["25", "15", "30.5", "below-expected"],
    ["55", "15", "30.5", "above-expected"],
  ] as const)(
    "assesses Winter's range for measured PaCO2 %s",
    (paCO2, hco3, expected, expectedInterpretation) => {
      const result = calculate({ pH: "7.30", paCO2, hco3 });
      expect(result.kind).toBe("valid");
      if (result.kind === "valid") {
        expect(result.primaryDisorder).toBe("metabolic-acidosis");
        expect(result.winterAssessment?.interpretation).toBe(expectedInterpretation);
        expect(result.winterAssessment?.expected.equals(expected)).toBe(true);
        expect(result.winterAssessment?.lower.equals(new Decimal(expected).minus(2))).toBe(true);
        expect(result.winterAssessment?.upper.equals(new Decimal(expected).plus(2))).toBe(true);
      }
    },
  );

  it("flags a possible mixed disorder when both measured values point toward the pH", () => {
    const result = calculate({ pH: "7.30", paCO2: "55", hco3: "15" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.possibleMixedDisorder).toBe(true);
      expect(result.winterAssessment?.interpretation).toBe("above-expected");
    }
  });

  it("calculates anion gap with decimal arithmetic", () => {
    expect(calculateAnionGap("140", "100", "20").equals("20")).toBe(true);
    expect(calculateAnionGap("140", "110", "22").equals("8")).toBe(true);
  });

  it.each([
    ["128", "100", "20", "8"],
    ["132", "100", "20", "12"],
  ] as const)("classifies anion gap boundary value %s", (
    sodium,
    chloride,
    hco3,
    expectedGap,
  ) => {
    const result = calculate({
      pH: "7.30",
      hco3,
      sodium,
      chloride,
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.classification).toBe("normal");
      expect(result.anionGap?.value.equals(expectedGap)).toBe(true);
    }
  });

  it("classifies anion gaps below and above the reference interval", () => {
    const low = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "115",
    });
    const high = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
    });
    expect(low.kind === "valid" && low.anionGap?.classification).toBe("low");
    expect(high.kind === "valid" && high.anionGap?.classification).toBe("high");
  });

  it("uses albumin correction to move a normal gap into the high range", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "110",
      albumin: "1.0",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("10")).toBe(true);
      expect(result.anionGap?.corrected?.equals("17.5")).toBe(true);
      expect(result.anionGap?.classification).toBe("high");
      expect(result.anionGap?.classificationUsesCorrectedValue).toBe(true);
    }
  });

  it("calculates AG 20 and albumin-corrected AG 25 for albumin 2.0 g/dL", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
      albumin: "2.0",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("20")).toBe(true);
      expect(result.anionGap?.corrected?.equals("25")).toBe(true);
      expect(result.anionGap?.classification).toBe("high");
    }
  });

  it("uses albumin correction to move a high gap into the normal range", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "106",
      albumin: "5.0",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("14")).toBe(true);
      expect(result.anionGap?.corrected?.equals("11.5")).toBe(true);
      expect(result.anionGap?.classification).toBe("normal");
    }
  });

  it("leaves anion gap 10 unchanged when albumin is 4.0 g/dL", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "110",
      albumin: "4.0",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("10")).toBe(true);
      expect(result.anionGap?.corrected?.equals("10")).toBe(true);
    }
  });

  it("calculates an uncorrected anion gap when albumin is omitted", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("20")).toBe(true);
      expect(result.anionGap?.corrected).toBeUndefined();
      expect(result.anionGap?.classificationUsesCorrectedValue).toBe(false);
    }
  });

  it("reports AG 10 as normal-gap metabolic acidosis without correction", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "110",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("10")).toBe(true);
      expect(result.anionGap?.classification).toBe("normal");
    }
  });

  it("displays an anion gap without classification outside metabolic acidosis", () => {
    const result = calculate({
      pH: "7.40",
      hco3: "24",
      sodium: "140",
      chloride: "100",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap?.value.equals("16")).toBe(true);
      expect(result.anionGap?.classification).toBeUndefined();
    }
  });

  it("does not calculate an anion gap when sodium or chloride is missing", () => {
    for (const input of [
      { sodium: "140", chloride: "" },
      { sodium: "", chloride: "100" },
    ]) {
      const result = calculate(input);
      expect(result.kind).toBe("valid");
      if (result.kind === "valid") {
        expect(result.anionGap).toBeUndefined();
        expect(Object.values(result.fieldErrors).some(Boolean)).toBe(true);
      }
    }
  });

  it("does not calculate an anion gap from albumin alone", () => {
    const result = calculate({ albumin: "2.0" });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.anionGap).toBeUndefined();
    }
  });

  it("retains the uncorrected gap but reports invalid albumin inline", () => {
    const result = calculate({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
      albumin: "40",
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.fieldErrors.albumin).toContain("1.0 to 6.0 g/dL");
      expect(result.anionGap?.value.equals("20")).toBe(true);
      expect(result.anionGap?.corrected).toBeUndefined();
    }
  });

  it.each([
    ["sodium", "99"],
    ["sodium", "181"],
    ["chloride", "49"],
    ["chloride", "141"],
    ["albumin", "0.9"],
    ["albumin", "6.1"],
  ] as const)("validates optional %s range at %s", (field, value) => {
    const result = calculate({
      sodium: "140",
      chloride: "100",
      [field]: value,
    });
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(result.fieldErrors[field]).toBeDefined();
      if (field === "sodium" || field === "chloride") {
        expect(result.anionGap).toBeUndefined();
      } else {
        expect(result.anionGap?.corrected).toBeUndefined();
      }
    }
  });

  it.each([
    { pH: "6.79" },
    { pH: "7.81" },
    { paCO2: "9" },
    { paCO2: "101" },
    { hco3: "2" },
    { hco3: "46" },
  ])("returns no result for out-of-range required values", (input) => {
    const result = calculate(input);
    expect(result.kind).toBe("invalid-required-input");
  });

  it("returns no result for missing required values", () => {
    const result = calculate({ pH: "" });
    expect(result.kind).toBe("invalid-required-input");
  });

  it("formats only displayed decimal values to one place", () => {
    expect(formatAdultAbgDecimal(new Decimal("12.34"))).toBe("12.3");
    expect(formatAdultAbgDecimal(new Decimal("12.35"))).toBe("12.4");
  });

  it("keeps Winter's bounds ordered for any valid triad", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 680, max: 780 }),
        fc.integer({ min: 10, max: 100 }),
        fc.integer({ min: 3, max: 45 }),
        (pHTenths, paCO2, hco3) => {
          const result = calculate({
            pH: new Decimal(pHTenths).div(100).toString(),
            paCO2: String(paCO2),
            hco3: String(hco3),
          });
          expect(result.kind).toBe("valid");
          if (result.kind === "valid" && result.winterAssessment) {
            expect(
              result.winterAssessment.lower.lessThanOrEqualTo(
                result.winterAssessment.upper,
              ),
            ).toBe(true);
          }
        },
      ),
    );
  });

  it("never classifies a corrected anion gap below 12 as high", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 680, max: 734 }),
        fc.integer({ min: 100, max: 180 }),
        fc.integer({ min: 50, max: 140 }),
        fc.integer({ min: 3, max: 21 }),
        fc.integer({ min: 10, max: 60 }),
        (pHTenths, sodium, chloride, hco3, albuminTenths) => {
          const result = calculate({
            pH: new Decimal(pHTenths).div(100).toString(),
            paCO2: "40",
            hco3: String(hco3),
            sodium: String(sodium),
            chloride: String(chloride),
            albumin: new Decimal(albuminTenths).div(10).toString(),
          });
          if (
            result.kind === "valid" &&
            result.anionGap?.corrected?.lessThan(12)
          ) {
            expect(result.anionGap.classification).not.toBe("high");
          }
        },
      ),
    );
  });
});

describe("adult ABG definition and UI", () => {
  it("keeps all four safety sentences exact, with the anion-gap sentence separate", () => {
    expect(adultAbgMessages.safetyNotes).toEqual([
      "This tool supports interpretation of arterial blood gas values. It does not establish a diagnosis or guide treatment.",
      "A normal pH does not exclude a mixed acid-base disorder.",
      "Not validated for venous blood gases, pediatric patients, or fetal blood.",
    ]);
    expect(adultAbgMessages.anionGapSafetyNote).toBe(
      "Anion gap interpretation depends on the laboratory's reference range and the patient's albumin. It does not identify the cause of a metabolic acidosis or guide treatment.",
    );
  });

  it("enables the calculator after completed clinical review and source verification", () => {
    const definition = validateCalculatorDefinition(
      abgDefinition,
      "src/calculators/adult-abg.json",
    );
    expect(definition.status).toBe("enabled");
    expect(definition.reviewer.name).toBe("Dr. Mehrab Hossain Khan");
    expect(definition.reviewer.signedOff).toBe(true);
    expect(definition.sources.every((source) => source.verified)).toBe(true);
    expect(
      calculatorDefinitions.find(({ id }) => id === "adult-abg")?.status,
    ).toBe("enabled");
  });

  it("renders labelled fields without unit selectors and includes the required safety notes", () => {
    const definition = validateCalculatorDefinition(
      abgDefinition,
      "src/calculators/adult-abg.json",
    );
    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );

    expect(markup).toContain('id="adult-abg-pH"');
    expect(markup).toContain("PaCO2 (mmHg)");
    expect(markup).toContain("HCO3 (mmol/L)");
    expect(markup).toContain("Sodium (mmol/L)");
    expect(markup).toContain("Chloride (mmol/L)");
    expect(markup).toContain("Albumin (g/dL)");
    expect(markup).not.toContain("Select a unit");
    expect(markup).toContain("Calculate ABG");
    expect(markup).toContain("Reset");
    expect(markup).toContain(
      "This tool supports interpretation of arterial blood gas values. It does not establish a diagnosis or guide treatment.",
    );
    for (const note of adultAbgMessages.safetyNotes) {
      expect(markup).toContain(note.replaceAll("'", "&#x27;"));
    }
    expect(markup).not.toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
    expect(markup).not.toContain("Albert MS");
    expect(markup).not.toContain("Winter's formula:");
  });

  it("shows the completed review record only on Information", () => {
    const definition = validateCalculatorDefinition(
      abgDefinition,
      "src/calculators/adult-abg.json",
    );
    const markup = renderToStaticMarkup(
      createElement(InformationScreen, { calculators: [definition] }),
    );
    expect(markup).toContain("Albert MS, Dell RB, Winters RW.");
    expect(markup).toContain("Adult Arterial Blood Gas with Anion Gap");
    expect(markup).toContain("Calculator version: 1.0.0");
    expect(markup).toContain("Reviewer: Dr. Mehrab Hossain Khan");
    expect(markup).toContain("Review date: 2026-12-20");
    expect(markup).toContain("Review status: approved for enablement after this fix is merged");
    expect(markup).toContain("reporting laboratory&#x27;s reference range takes precedence");
    expect(markup).toContain("Winter&#x27;s expected PaCO2 = (1.5 x HCO3) + 8");
    expect(markup).toContain("Albumin-corrected anion gap = anion gap + 2.5 x (4.0 - albumin in g/dL)");
    expect(markup).toContain("Clinical inputs are temporary and not persisted.");
  });

  it("does not show the anion-gap sentence when sodium and chloride are absent", () => {
    const markup = renderResult();
    expect(markup).not.toContain("Anion gap:");
    expect(markup).not.toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
  });

  it("shows the anion-gap result and safety sentence together", () => {
    const markup = renderResult({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
    });
    expect(markup).toContain("Anion gap:");
    expect(markup).toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
  });

  it("shows the not-interpreted note and safety sentence for a gap outside metabolic acidosis", () => {
    const markup = renderResult({
      sodium: "140",
      chloride: "100",
    });
    expect(markup).toContain(adultAbgMessages.anionGapNotInterpreted);
    expect(markup).toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
  });

  it("shows the uncorrected anion gap and safety sentence when albumin is missing", () => {
    const markup = renderResult({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
    });
    expect(markup).toContain("Anion gap:");
    expect(markup).toContain("20.0 mEq/L");
    expect(markup).toContain(adultAbgMessages.uncorrectedAlbuminNote);
    expect(markup).toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
  });

  it("shows corrected and uncorrected gaps plus the safety sentence when albumin is present", () => {
    const markup = renderResult({
      pH: "7.30",
      hco3: "20",
      sodium: "140",
      chloride: "100",
      albumin: "2.0",
    });
    expect(markup).toContain("Anion gap:");
    expect(markup).toContain("20.0 mEq/L");
    expect(markup).toContain("Albumin-corrected anion gap:");
    expect(markup).toContain("25.0 mEq/L");
    expect(markup).toContain(adultAbgMessages.correctedClassificationNote);
    expect(markup).toContain(renderedText(adultAbgMessages.anionGapSafetyNote));
  });

  it("does not persist or send clinical inputs or results", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    const indexedDB = { open: vi.fn(), deleteDatabase: vi.fn() };
    const document = { cookie: "" };
    const location = { href: "https://example.test/" };
    const history = { pushState: vi.fn(), replaceState: vi.fn() };
    const navigator = { sendBeacon: vi.fn() };
    const fetch = vi.fn();
    const analytics = vi.fn();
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
    try {
      const markup = renderResult({
        pH: "7.30",
        hco3: "20",
        sodium: "140",
        chloride: "100",
      });
      expect(markup).toContain("Anion gap:");
      expect(storage.values.size).toBe(0);
      expect(indexedDB.open).not.toHaveBeenCalled();
      expect(indexedDB.deleteDatabase).not.toHaveBeenCalled();
      expect(document.cookie).toBe("");
      expect(location.href).toBe("https://example.test/");
      expect(history.pushState).not.toHaveBeenCalled();
      expect(history.replaceState).not.toHaveBeenCalled();
      expect(navigator.sendBeacon).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
      expect(analytics).not.toHaveBeenCalled();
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
