import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  validateCalculatorDefinition,
  type CalculatorDefinition,
} from "../src/registry/calculatorDefinition";
import {
  releaseGateFailures,
  type RegisteredReviewerSignoff,
} from "../src/registry/releaseGate";

const rootDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const calculatorsDirectory = join(rootDirectory, "src", "calculators");
const reviewerRegisterPath = join(rootDirectory, "register", "reviewer-signoffs.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readReviewerSignoffs(): RegisteredReviewerSignoff[] {
  const parsed: unknown = JSON.parse(readFileSync(reviewerRegisterPath, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new TypeError("Reviewer sign-off register must contain a JSON array.");
  }

  const entries: unknown[] = parsed;
  return entries.map((entry, index) => {
    if (
      !isRecord(entry) ||
      typeof entry.calculatorId !== "string" ||
      typeof entry.reviewerName !== "string" ||
      typeof entry.signedOffAt !== "string"
    ) {
      throw new TypeError(
        `Reviewer sign-off register entry ${index} must include calculatorId, reviewerName, and signedOffAt strings.`,
      );
    }
    return {
      calculatorId: entry.calculatorId,
      reviewerName: entry.reviewerName,
      signedOffAt: entry.signedOffAt,
    };
  });
}

export function runReleaseGate(): number {
  const errors: string[] = [];
  const ids = new Set<string>();
  let definitionCount = 0;
  let enabledCount = 0;
  let registeredSignoffs: RegisteredReviewerSignoff[];
  try {
    registeredSignoffs = readReviewerSignoffs();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Release gate failed: ${message}`);
    return 1;
  }

  for (const filename of readdirSync(calculatorsDirectory).filter((file) =>
    file.endsWith(".json"),
  )) {
    const sourcePath = join(calculatorsDirectory, filename);
    const sourceName = relative(rootDirectory, sourcePath);

    let definition: CalculatorDefinition;
    try {
      const source: unknown = JSON.parse(readFileSync(sourcePath, "utf8"));
      definition = validateCalculatorDefinition(source, sourceName);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(message);
      continue;
    }

    definitionCount += 1;
    if (ids.has(definition.id)) {
      errors.push(`${sourceName}: duplicate calculator id "${definition.id}".`);
      continue;
    }
    ids.add(definition.id);

    if (definition.status === "enabled") {
      enabledCount += 1;
    }

    const failures = releaseGateFailures(
      definition,
      (testFile) => {
        const absolutePath = resolve(rootDirectory, testFile);
        const relativePath = relative(rootDirectory, absolutePath);
        const isInsideRepository =
          !isAbsolute(relativePath) &&
          relativePath !== ".." &&
          !relativePath.startsWith(`..${sep}`);
        return (
          isInsideRepository &&
          existsSync(absolutePath) &&
          statSync(absolutePath).isFile()
        );
      },
      registeredSignoffs,
    );

    for (const failure of failures) {
      errors.push(`${sourceName}: enabled calculator "${definition.id}" ${failure}.`);
    }
  }

  if (errors.length > 0) {
    console.error(`Release gate failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
    return 1;
  }

  console.log(
    `Release gate passed: ${definitionCount} calculator definition(s), ${enabledCount} enabled.`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runReleaseGate();
}
