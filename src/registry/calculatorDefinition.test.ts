import { describe, expect, it } from "vitest";
import { validateCalculatorDefinition } from "./calculatorDefinition";

interface DefinitionFixture {
  id: string;
  name: string;
  category: string;
  inputs: Array<{
    kind: string;
    id: string;
    label: string;
    quantity: string;
    units: string[];
    plausibilityBounds: {
      unit: string;
      minimum: string;
      maximum?: string;
    };
  }>;
  methodVersion: string;
  safetyWarnings: string[];
  status: string;
  sources: Array<{ title: string; url: string; verified: boolean }>;
  reviewer: { name: string; signedOff: boolean; signedOffAt: null };
  testFiles: string[];
  disabledReason: string;
}

function sampleDefinition(): DefinitionFixture {
  return {
    id: "schema-test",
    name: "Schema test",
    category: "Test",
    inputs: [
      {
        kind: "quantity",
        id: "input",
        label: "Input",
        quantity: "weight",
        units: ["kg", "lb"],
        plausibilityBounds: { unit: "kg", minimum: "0" },
      },
    ],
    methodVersion: "test",
    safetyWarnings: ["Test-only definition."],
    status: "disabled",
    sources: [],
    reviewer: {
      name: "Pending reviewer",
      signedOff: false,
      signedOffAt: null,
    },
    testFiles: [],
    disabledReason: "Test-only definition.",
  };
}

describe("calculator definition schema", () => {
  it("accepts a structurally valid disabled definition", () => {
    expect(
      validateCalculatorDefinition(sampleDefinition(), "test fixture").status,
    ).toBe("disabled");
  });

  it("rejects a unit that is not registered for its quantity", () => {
    const definition = sampleDefinition();
    const input = definition.inputs[0];
    input.units.push("stone");

    expect(() =>
      validateCalculatorDefinition(definition, "test fixture"),
    ).toThrow('Unknown unit "stone" for weight.');
  });

  it("rejects plausibility bounds whose minimum exceeds their maximum", () => {
    const definition = sampleDefinition();
    const input = definition.inputs[0];
    input.plausibilityBounds = {
      ...input.plausibilityBounds,
      minimum: "2",
      maximum: "1",
    };

    expect(() =>
      validateCalculatorDefinition(definition, "test fixture"),
    ).toThrow('Input "input" in test fixture has a minimum greater than its maximum.');
  });
});
