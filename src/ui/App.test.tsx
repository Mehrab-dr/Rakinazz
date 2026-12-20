import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { InformationScreen } from "./InformationScreen";
import { calculatorDefinitions } from "../registry/calculatorCatalog";

describe("App", () => {
  it("renders navigation and does not claim offline readiness before confirmation", () => {
    const markup = renderToStaticMarkup(createElement(App));

    expect(markup).toContain("<h1>RakinaZ</h1>");
    expect(markup).toContain('href="#main-content"');
    expect(markup).toContain('aria-label="Main navigation"');
    expect(markup).toContain("All calculators");
    expect(markup).toContain("Information");
    expect(markup).toContain("Body mass index (adult)");
    expect(markup).toContain("CKD-EPI 2021 eGFRcr");
    expect(markup).toContain("Estimated date of delivery (EDD)");
    expect(markup).toContain("Adult Glasgow Coma Scale");
    expect(markup).toContain("Adult arterial blood gas (ABG)");
    expect(markup).toContain("Serum Osmolality");
    expect(markup).not.toContain("Ready for offline use");
  });

  it("enables calculators after clinical review and source verification", () => {
    expect(
      calculatorDefinitions
        .filter((calculator) => calculator.status === "enabled")
        .map((calculator) => calculator.id)
        .sort(),
    ).toEqual([
      "adult-abg",
      "adult-bmi",
      "adult-gcs",
      "ckd-epi-2021-egfrcr",
      "estimated-average-glucose",
      "estimated-due-date",
      "serum-osmolality",
    ]);
  });

  it("keeps the adult GCS calculator enabled in the registry", () => {
    expect(
      calculatorDefinitions.find((calculator) => calculator.id === "adult-gcs")
        ?.status,
    ).toBe("enabled");
  });

  it("keeps the adult ABG calculator enabled after clinical review", () => {
    expect(
      calculatorDefinitions.find((calculator) => calculator.id === "adult-abg")
        ?.status,
    ).toBe("enabled");
  });

  it("enables serum osmolality after named reviewer sign-off", () => {
    const definition = calculatorDefinitions.find(
      (calculator) => calculator.id === "serum-osmolality",
    );
    expect(definition?.status).toBe("enabled");
    expect(definition?.reviewer.name).toBe("Dr. Mehrab Hossain Khan");
    expect(definition?.reviewer.signedOff).toBe(true);
    expect(definition?.reviewer.signedOffAt).toBe("2026-12-20");
  });

  it("renders the EDD source on the Information screen", () => {
    const markup = renderToStaticMarkup(
      createElement(InformationScreen, {
        calculators: calculatorDefinitions.filter(
          (calculator) => calculator.id === "estimated-due-date",
        ),
      }),
    );

    expect(markup).toContain("ACOG Committee Opinion No. 579");
    expect(markup).toContain("NICE guideline NG201");
    expect(markup).toContain("9-month-and-7-day method");
    expect(markup).toContain("add 261 days");
    expect(markup).toContain("add 263 days");
    expect(markup).not.toContain("ACOG Committee Opinion No. 700");
  });

  it("renders the WHO source details only in the Information screen", () => {
    const markup = renderToStaticMarkup(
      createElement(InformationScreen, {
        calculators: [],
      }),
    );
    expect(markup).toContain("No calculator methods or sources are registered yet.");

    const bmiMarkup = renderToStaticMarkup(
      createElement(InformationScreen, {
        calculators: [
          {
            id: "adult-bmi",
            name: "Body mass index (adult)",
            category: "Body measurements",
            inputs: [],
            methodVersion: "1.0",
            safetyWarnings: [],
            status: "disabled",
            sources: [
              {
                title: "WHO, Nutrition for a healthy life - WHO recommendations",
                url: "https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index",
                verified: true,
              },
            ],
            reviewer: {
              name: "Dr. Mehrab Hossain Khan",
              signedOff: false,
              signedOffAt: "2026-12-19",
            },
            testFiles: ["src/calculators/adult-bmi.test.ts"],
            disabledReason: "Pending reviewer confirmation.",
          },
        ],
      }),
    );
    expect(bmiMarkup).toContain("WHO, Nutrition for a healthy life");
    expect(bmiMarkup).toContain("2026-12-19");
    expect(bmiMarkup).toContain("23.0");
  });

  it("renders the complete CKD-EPI and ADAG source details only in Information", () => {
    const markup = renderToStaticMarkup(
      createElement(InformationScreen, {
        calculators: calculatorDefinitions.filter((calculator) =>
          ["ckd-epi-2021-egfrcr", "estimated-average-glucose"].includes(
            calculator.id,
          ),
        ),
      }),
    );

    expect(markup).toContain(
      "New Creatinine- and Cystatin C-Based Equations to Estimate GFR without Race",
    );
    expect(markup).toContain("National Kidney Foundation, CKD-EPI Creatinine Equation (2021).");
    expect(markup).toContain("Nathan DM, Kuenen J, Borg R, Zheng H");
    expect(markup).toContain("American Diabetes Association, eAG/A1C Conversion Calculator.");
    expect(markup).toContain("2026-12-20");
    expect(markup).toContain(
      "The formula comes from the ADAG study and describes the relationship between HbA1c and average glucose.",
    );
  });
});
