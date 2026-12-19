import { describe, expect, it } from "vitest";
import {
  releaseGateFailures,
  type RegisteredReviewerSignoff,
  type ReleaseGateDefinition,
} from "./releaseGate";

const fullyReviewedEnabledDefinition: ReleaseGateDefinition = {
  id: "sample-calculator",
  status: "enabled",
  sources: [{ title: "Source", url: "https://example.invalid", verified: true }],
  testFiles: ["src/calculators/sample-calculator.test.ts"],
  reviewer: {
    name: "Named Reviewer",
    signedOff: true,
    signedOffAt: "2026-01-01T00:00:00Z",
  },
};
const matchingSignoff: RegisteredReviewerSignoff = {
  calculatorId: "sample-calculator",
  reviewerName: "Named Reviewer",
  signedOffAt: "2026-01-01T00:00:00Z",
};

describe("calculator release gate", () => {
  it("accepts an enabled definition with verified source, existing tests, and reviewer sign-off", () => {
    expect(
      releaseGateFailures(fullyReviewedEnabledDefinition, () => true, [
        matchingSignoff,
      ]),
    ).toEqual([]);
  });

  it("rejects an enabled definition missing any release prerequisite", () => {
    const definition: ReleaseGateDefinition = {
      ...fullyReviewedEnabledDefinition,
      sources: [{ title: "Unverified source", url: "https://example.invalid", verified: false }],
      testFiles: [],
      reviewer: {
        name: "",
        signedOff: false,
        signedOffAt: null,
      },
    };

    expect(releaseGateFailures(definition, () => false, [])).toEqual([
      "requires verified source material",
      "requires existing calculator test files",
      "requires a named reviewer sign-off with a valid date",
    ]);
  });

  it("does not enforce release prerequisites while a definition is disabled", () => {
    expect(
      releaseGateFailures(
        {
          ...fullyReviewedEnabledDefinition,
          status: "disabled",
          sources: [],
          testFiles: [],
          reviewer: { name: "", signedOff: false, signedOffAt: null },
        },
        () => false,
        [],
      ),
    ).toEqual([]);
  });

  it("requires the reviewer sign-off to be present in the register", () => {
    expect(
      releaseGateFailures(fullyReviewedEnabledDefinition, () => true, []),
    ).toContain("requires a matching named reviewer sign-off in the register");
  });

  it("does not allow a dummy calculator to be enabled without a verified source record", () => {
    expect(
      releaseGateFailures(
        { ...fullyReviewedEnabledDefinition, sources: [] },
        () => true,
        [matchingSignoff],
      ),
    ).toContain("requires verified source material");
  });

  it("does not allow a dummy calculator to be enabled without a reviewer record", () => {
    expect(
      releaseGateFailures(fullyReviewedEnabledDefinition, () => true, []),
    ).toContain("requires a matching named reviewer sign-off in the register");
  });

  it("does not allow a dummy calculator to be enabled when its tests fail", () => {
    expect(
      releaseGateFailures(fullyReviewedEnabledDefinition, () => false, [
        matchingSignoff,
      ]),
    ).toContain("requires existing calculator test files");
  });
});
