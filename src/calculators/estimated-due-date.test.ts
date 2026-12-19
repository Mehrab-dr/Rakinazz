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
import { InformationScreen } from "../ui/InformationScreen";
import {
  datePickerValueFromDmy,
  dmyValueFromDatePicker,
  localDatePickerMaximum,
} from "../ui/datePickerValue";
import {
  calculateEstimatedDueDate,
  classifyEddTermCategory,
  formatEddGestationalAge,
  resetEddModeState,
} from "../engine/estimatedDueDate";

const today = "20/12/2026";

function calculateLmp(lmpDate: string, cycleLength = "") {
  return calculateEstimatedDueDate({
    datingMethod: "lmp",
    lmpDate,
    cycleLength,
    today,
  });
}

function calculateArt(transferDate: string, embryoStage: string) {
  return calculateEstimatedDueDate({
    datingMethod: "ivf-art",
    transferDate,
    embryoStage,
    today,
  });
}

describe("LMP-based estimated due date", () => {
  it("uses the 9-month-and-7-day method and optional cycle adjustment", () => {
    expect(calculateLmp("10/05/2026", "28").eddISO).toBe("2027-02-17");
    expect(calculateLmp("10/05/2026", "30").eddISO).toBe("2027-02-19");
    expect(calculateLmp("31/01/2026", "28").eddISO).toBe("2026-11-07");
    expect(calculateLmp("10/05/2026").eddISO).toBe("2027-02-17");
  });

  it("accepts cycle lengths 21 and 35 and rejects values outside the range", () => {
    expect(calculateLmp("10/05/2026", "21").cycleLengthUsed).toBe(21);
    expect(calculateLmp("10/05/2026", "35").cycleLengthUsed).toBe(35);
    for (const cycleLength of ["20", "36"]) {
      expect(() => calculateLmp("10/05/2026", cycleLength)).toThrow(
        "Cycle length must be between 21 and 35 days.",
      );
    }
    for (const cycleLength of ["30.5", "text"]) {
      expect(() => calculateLmp("10/05/2026", cycleLength)).toThrow(
        "Cycle length must be a whole number between 21 and 35 days.",
      );
    }
  });

  it("validates required, formatted, calendar-valid, bounded dates", () => {
    expect(() => calculateLmp("")).toThrow("Enter the first day of the LMP.");
    expect(() => calculateLmp("21/12/2026")).toThrow(
      "The LMP cannot be in the future.",
    );
    for (const date of ["31/04/2026", "29/02/2025", "1/05/2026", "1x/05/2026"]) {
      expect(() => calculateLmp(date)).toThrow(
        "Enter a valid date in DD/MM/YYYY format.",
      );
    }
    expect(calculateLmp("29/02/2024").lmpISO).toBe("2024-02-29");
    expect(() =>
      calculateEstimatedDueDate({
        datingMethod: "lmp",
        lmpDate: "31/12/1899",
        today,
      }),
    ).toThrow("Enter a valid LMP date.");
    expect(calculateLmp(" 10/05/2026 ").lmpISO).toBe("2026-05-10");
  });

  it("warns for an LMP more than 294 days ago without blocking calculation", () => {
    const result = calculateLmp("23/02/2026");
    expect(result.eddISO).toBe("2026-12-02");
    expect(result.warning).toBe(
      "This LMP gives a gestational age over 42 weeks. Check the date before relying on the result.",
    );
  });
});

describe("IVF/ART estimated due date", () => {
  it("adds the specified number of calendar days for each embryo stage", () => {
    expect(calculateArt("10/05/2026", "day-5").eddISO).toBe("2027-01-26");
    expect(calculateArt("10/05/2026", "day-3").eddISO).toBe("2027-01-28");
    expect(calculateArt("01/01/2026", "day-5").eddISO).toBe("2026-09-19");
    expect(calculateArt("01/01/2026", "day-3").eddISO).toBe("2026-09-21");
  });

  it("rejects future, blank, malformed, too-early transfer dates and missing or invalid stages", () => {
    expect(() => calculateArt("", "day-5")).toThrow(
      "Enter the embryo transfer date.",
    );
    expect(() => calculateArt("21/12/2026", "day-5")).toThrow(
      "The transfer date cannot be in the future.",
    );
    expect(() => calculateArt("31/04/2026", "day-5")).toThrow(
      "Enter a valid date in DD/MM/YYYY format.",
    );
    expect(() =>
      calculateEstimatedDueDate({
        datingMethod: "ivf-art",
        transferDate: "31/12/1899",
        embryoStage: "day-5",
        today,
      }),
    ).toThrow("Enter a valid transfer date.");
    expect(() => calculateArt("10/05/2026", "")).toThrow(
      "Select a valid embryo stage.",
    );
    expect(() => calculateArt("10/05/2026", "day-4")).toThrow(
      "Select a valid embryo stage.",
    );
  });

  it("warns for a transfer date more than 280 days ago and marks GA as ART-derived", () => {
    const result = calculateArt("01/01/2026", "day-5");
    expect(result.warning).toBe(
      "This transfer date gives a gestational age over 40 weeks. Check the transfer date and embryo stage.",
    );
    expect(result.datingMethod).toBe("ivf-art");
    expect(formatEddGestationalAge(result)).toContain("(ART-derived)");
  });
});

describe("gestational age and term categories", () => {
  it("calculates gestational age from the final EDD", () => {
    const result = calculateLmp("10/05/2026", "28");
    expect(result.eddISO).toBe("2027-02-17");
    expect(result.gestationalAgeDays).toBe(221);
    expect(result.gestationalAgeWeeks).toBe(31);
    expect(result.gestationalAgeRemainderDays).toBe(4);
    expect(formatEddGestationalAge(result)).toBe(
      "Gestational age today: 31 weeks 4 days",
    );
  });

  it.each([
    [258, "preterm"],
    [259, "early term"],
    [272, "early term"],
    [273, "full term"],
    [286, "full term"],
    [287, "late term"],
    [293, "late term"],
    [294, "postterm"],
  ] as const)("classifies gestational age day %i as %s", (days, expected) => {
    expect(classifyEddTermCategory(days)).toBe(expected);
  });
});

describe("EDD mode state and screen", () => {
  it("converts picker ISO values to the validated DD/MM/YYYY form", () => {
    expect(datePickerValueFromDmy("29/02/2024")).toBe("2024-02-29");
    expect(datePickerValueFromDmy("invalid")).toBe("");
    expect(dmyValueFromDatePicker("2024-02-29")).toBe("29/02/2024");
    expect(dmyValueFromDatePicker("")).toBe("");
    const now = new Date();
    expect(localDatePickerMaximum()).toBe(
      `${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
  });

  it("clears all values whenever the dating mode changes in either direction", () => {
    const lmpToArt = resetEddModeState(
      {
        datingMethod: "lmp",
        values: { lmp: "10/05/2026", "cycle-length": "30" },
        result: calculateLmp("10/05/2026", "30"),
        error: "Previous calculation error",
      },
      "ivf-art",
    );
    expect(lmpToArt).toEqual({
      datingMethod: "ivf-art",
      values: {},
      result: undefined,
      error: "",
    });
    const artToLmp = resetEddModeState(
      {
        datingMethod: "ivf-art",
        values: { "transfer-date": "10/05/2026", "embryo-stage": "day-5" },
        result: calculateArt("10/05/2026", "day-5"),
        error: "Previous calculation error",
      },
      "lmp",
    );
    expect(artToLmp).toEqual({
      datingMethod: "lmp",
      values: {},
      result: undefined,
      error: "",
    });
  });

  it("renders one default LMP mode and the IVF/ART-only inputs and explanation", () => {
    const definition = validateCalculatorDefinition(
      eddDefinition,
      "src/calculators/estimated-due-date.json",
    );
    const markup = renderToStaticMarkup(
      createElement(CalculatorScreen, {
        calculator: definition,
        onBack: () => undefined,
      }),
    );
    expect(markup).toContain('id="dating-method"');
    expect(markup).toContain('value="lmp"');
    expect(markup).toContain("First day of LMP");
    expect(markup).toContain("Cycle length (days)");
    expect(markup).toContain('type="date"');
    expect(markup).toContain('lang="en-GB"');
    expect(markup).toContain("Date format: DD/MM/YYYY.");
    expect(markup).toMatch(/max="\d{4}-\d{2}-\d{2}"/);
    expect(markup).not.toContain("Embryo transfer date");
    expect(markup).not.toContain("ACOG Committee Opinion No. 700");

    expect(definition.inputs.find(({ id }) => id === "embryo-stage")).toMatchObject({
      kind: "choice",
      options: [
        { value: "day-5", label: "Day 5 blastocyst" },
        { value: "day-3", label: "Day 3 embryo" },
      ],
    });
  });

  it("keeps clinical values out of all browser storage", () => {
    const storage = {
      values: new Map<string, string>(),
      getItem: (key: string) => storage.values.get(key) ?? null,
      setItem: (key: string, value: string) => storage.values.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    try {
      calculateLmp("10/05/2026", "30");
      calculateArt("10/05/2026", "day-5");
      expect(storage.values.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("EDD definition and release gate", () => {
  it("records both verified sources and the clinical reviewer sign-off", () => {
    const definition = validateCalculatorDefinition(
      eddDefinition,
      "src/calculators/estimated-due-date.json",
    );
    expect(definition.status).toBe("enabled");
    expect(definition.disabledReason).toBeNull();
    expect(definition.sources.every(({ verified }) => verified)).toBe(true);
    expect(definition.sources.map(({ title }) => title)).toEqual([
      "ACOG Committee Opinion No. 579: Definition of Term Pregnancy",
      "NICE NG201: Antenatal care",
    ]);

    const signoffs: RegisteredReviewerSignoff[] = reviewerSignoffs.map(
      ({ calculatorId, reviewerName, signedOffAt }) => ({
        calculatorId,
        reviewerName,
        signedOffAt,
      }),
    );
    expect(releaseGateFailures(definition, () => true, signoffs)).toEqual([]);
    expect(releaseGateFailures(definition, () => true, [])).toContain(
      "requires a matching named reviewer sign-off in the register",
    );
  });

  it("documents the term and ultrasound sources on Information, not the calculator form", () => {
    const definition = validateCalculatorDefinition(
      eddDefinition,
      "src/calculators/estimated-due-date.json",
    );
    const infoMarkup = renderToStaticMarkup(
      createElement(InformationScreen, { calculators: [definition] }),
    );
    expect(infoMarkup).toContain("ACOG Committee Opinion No. 579");
    expect(infoMarkup).toContain("NICE guideline NG201");
    expect(infoMarkup).toContain("9-month-and-7-day method");
    expect(infoMarkup).toContain("add 261 days");
    expect(infoMarkup).toContain("add 263 days");
    expect(infoMarkup).not.toContain("ACOG Committee Opinion No. 700");
  });

  it("includes EDD in the enabled calculator set after its review gate passes", () => {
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
