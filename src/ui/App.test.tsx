import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";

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
});
