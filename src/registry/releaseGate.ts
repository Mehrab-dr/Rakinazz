import type { CalculatorDefinition } from "./calculatorDefinition";

export type ReleaseGateDefinition = Pick<
  CalculatorDefinition,
  "id" | "status" | "sources" | "testFiles" | "reviewer"
>;

export interface RegisteredReviewerSignoff {
  readonly calculatorId: string;
  readonly reviewerName: string;
  readonly signedOffAt: string;
}

export function releaseGateFailures(
  definition: ReleaseGateDefinition,
  testFileExists: (file: string) => boolean,
  registeredSignoffs: readonly RegisteredReviewerSignoff[],
): string[] {
  if (definition.status !== "enabled") {
    return [];
  }

  const failures: string[] = [];
  if (
    definition.sources.length === 0 ||
    definition.sources.some((source) => !source.verified)
  ) {
    failures.push("requires verified source material");
  }

  if (
    definition.testFiles.length === 0 ||
    definition.testFiles.some((file) => !testFileExists(file))
  ) {
    failures.push("requires existing calculator test files");
  }

  if (
    definition.reviewer.name.trim().length === 0 ||
    !definition.reviewer.signedOff ||
    definition.reviewer.signedOffAt === null ||
    Number.isNaN(Date.parse(definition.reviewer.signedOffAt))
  ) {
    failures.push("requires a named reviewer sign-off with a valid date");
  } else if (
    !registeredSignoffs.some(
      (signoff) =>
        signoff.calculatorId === definition.id &&
        signoff.reviewerName === definition.reviewer.name &&
        signoff.signedOffAt === definition.reviewer.signedOffAt,
    )
  ) {
    failures.push("requires a matching named reviewer sign-off in the register");
  }

  return failures;
}
