import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { InformationScreen } from "./InformationScreen";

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
    expect(markup).toContain("Unavailable:");
    expect(markup).not.toContain("Ready for offline use");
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
});
