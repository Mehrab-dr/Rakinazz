import Ajv from "ajv";
import Decimal from "decimal.js";
import calculatorSchema from "./calculator.schema.json" with { type: "json" };
import {
  canonicalUnitFor,
  resolveUnit,
  type QuantityType,
  type UnitId,
} from "./unitRegistry";

export interface QuantityCalculatorInputDefinition {
  readonly kind: "quantity";
  readonly id: string;
  readonly label: string;
  readonly quantity: QuantityType;
  readonly units: readonly UnitId<QuantityType>[];
  readonly plausibilityBounds: {
    readonly unit: string;
    readonly minimum?: string;
    readonly maximum?: string;
  } | null;
}

export interface ChoiceCalculatorInputDefinition {
  readonly kind: "choice";
  readonly id: string;
  readonly label: string;
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

export interface DateCalculatorInputDefinition {
  readonly kind: "date";
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
}

export interface TextCalculatorInputDefinition {
  readonly kind: "text";
  readonly id: string;
  readonly label: string;
  readonly inputMode: "text" | "numeric";
  readonly required: boolean;
}

export type CalculatorInputDefinition =
  | QuantityCalculatorInputDefinition
  | ChoiceCalculatorInputDefinition
  | DateCalculatorInputDefinition
  | TextCalculatorInputDefinition;

export interface CalculatorSource {
  readonly title: string;
  readonly url: string;
  readonly verified: boolean;
}

export interface CalculatorDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly inputs: readonly CalculatorInputDefinition[];
  readonly methodVersion: string;
  readonly safetyWarnings: readonly string[];
  readonly status: "enabled" | "disabled";
  readonly sources: readonly CalculatorSource[];
  readonly reviewer: {
    readonly name: string;
    readonly signedOff: boolean;
    readonly signedOffAt: string | null;
  };
  readonly testFiles: readonly string[];
  readonly disabledReason: string | null;
}

const ajv = new Ajv({ allErrors: true, strict: true });
const validateSchema = ajv.compile<CalculatorDefinition>(calculatorSchema);

export function validateCalculatorDefinition(
  value: unknown,
  sourceName: string,
): CalculatorDefinition {
  if (!validateSchema(value)) {
    throw new TypeError(
      `Invalid calculator definition ${sourceName}: ${ajv.errorsText(validateSchema.errors)}`,
    );
  }

  const inputIds = new Set<string>();
  for (const input of value.inputs) {
    if (inputIds.has(input.id)) {
      throw new TypeError(`Duplicate input id "${input.id}" in ${sourceName}.`);
    }
    inputIds.add(input.id);

    if (input.kind === "choice") {
      const optionValues = new Set(input.options.map(({ value: option }) => option));
      if (optionValues.size !== input.options.length) {
        throw new TypeError(`Input "${input.id}" in ${sourceName} has duplicate options.`);
      }
      continue;
    }
    if (input.kind === "date" || input.kind === "text") {
      continue;
    }

    const canonicalUnit = canonicalUnitFor(input.quantity);
    if (!input.units.includes(canonicalUnit)) {
      throw new TypeError(
        `Input "${input.id}" in ${sourceName} must offer its canonical unit ${canonicalUnit}.`,
      );
    }

    for (const unit of input.units) {
      resolveUnit(input.quantity, unit);
    }

    if (input.plausibilityBounds === null) {
      continue;
    }
    if (input.plausibilityBounds.unit !== canonicalUnit) {
      throw new TypeError(
        `Input "${input.id}" in ${sourceName} must express plausibility bounds in ${canonicalUnit}.`,
      );
    }

    const { minimum, maximum } = input.plausibilityBounds;
    if (
      minimum !== undefined &&
      maximum !== undefined &&
      new Decimal(minimum).greaterThan(maximum)
    ) {
      throw new RangeError(
        `Input "${input.id}" in ${sourceName} has a minimum greater than its maximum.`,
      );
    }
  }

  return value;
}
