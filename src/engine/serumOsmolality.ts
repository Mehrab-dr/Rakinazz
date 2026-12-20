import Ajv, { type ErrorObject } from "ajv";
import Decimal from "decimal.js";

const CalculationDecimal = Decimal.clone({ precision: 40 });
const decimalInputPattern = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

export interface SerumOsmolalityInput {
  readonly sodium: string;
  readonly glucose: string;
  readonly bun: string;
  readonly measuredOsmolality: string;
}

export type SerumOsmolalityField = keyof SerumOsmolalityInput;
export type SerumOsmolalityFieldErrors = Partial<
  Record<SerumOsmolalityField, string>
>;
export type SerumOsmolalityRangeStatus = "below" | "within" | "above";

interface ValidSerumOsmolalityBase {
  readonly kind: "valid";
  readonly calculatedOsmolality: Decimal;
  readonly rangeStatus: SerumOsmolalityRangeStatus;
  readonly fieldErrors: SerumOsmolalityFieldErrors;
}

export type SerumOsmolalityCalculation =
  | {
      readonly kind: "invalid-required-input";
      readonly fieldErrors: SerumOsmolalityFieldErrors;
    }
  | (ValidSerumOsmolalityBase & {
      readonly measuredOsmolality: Decimal;
      readonly osmolalGap: Decimal;
    })
  | (ValidSerumOsmolalityBase & {
      readonly measuredOsmolality?: undefined;
      readonly osmolalGap?: never;
    });

type DecimalRange = readonly [minimum: string, maximum: string];

const ajv = new Ajv({ allErrors: true, strict: true });
ajv.addKeyword({
  keyword: "decimalRange",
  type: "string",
  schemaType: "array",
  validate: (range: DecimalRange, value: string) => {
    if (!decimalInputPattern.test(value)) {
      return false;
    }
    const decimal = new CalculationDecimal(value);
    return (
      decimal.greaterThanOrEqualTo(range[0]) &&
      decimal.lessThanOrEqualTo(range[1])
    );
  },
});

const optionalDecimal = (range: DecimalRange) => ({
  anyOf: [
    { const: "" },
    {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: range,
    },
  ],
});

const validateInput = ajv.compile<SerumOsmolalityInput>({
  type: "object",
  additionalProperties: false,
  required: ["sodium", "glucose", "bun", "measuredOsmolality"],
  properties: {
    sodium: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["100", "180"],
    },
    glucose: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["20", "1000"],
    },
    bun: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["2", "200"],
    },
    measuredOsmolality: optionalDecimal(["200", "400"]),
  },
});

const fieldLabels: Record<SerumOsmolalityField, string> = {
  sodium: "Sodium",
  glucose: "Glucose",
  bun: "BUN",
  measuredOsmolality: "Measured osmolality",
};

const fieldRanges: Record<SerumOsmolalityField, string> = {
  sodium: "100 to 180 mmol/L",
  glucose: "20 to 1000 mg/dL",
  bun: "2 to 200 mg/dL",
  measuredOsmolality: "200 to 400 mOsm/kg",
};

function isSerumOsmolalityField(value: string): value is SerumOsmolalityField {
  return Object.hasOwn(fieldLabels, value);
}

function fieldFromAjvError(error: ErrorObject): SerumOsmolalityField | undefined {
  const property = error.instancePath.split("/").at(-1);
  return property && isSerumOsmolalityField(property) ? property : undefined;
}

function validationErrors(
  input: SerumOsmolalityInput,
  errors: readonly ErrorObject[],
): SerumOsmolalityFieldErrors {
  const fieldErrors: SerumOsmolalityFieldErrors = {};
  for (const error of errors) {
    const field = fieldFromAjvError(error);
    if (!field || fieldErrors[field]) {
      continue;
    }
    const value = input[field];
    fieldErrors[field] =
      value.trim().length === 0 && field !== "measuredOsmolality"
        ? `${fieldLabels[field]} is required.`
        : `Enter a valid ${fieldLabels[field]} from ${fieldRanges[field]}.`;
  }
  return fieldErrors;
}

function rangeStatus(value: Decimal): SerumOsmolalityRangeStatus {
  if (value.lessThan(275)) {
    return "below";
  }
  if (value.greaterThan(295)) {
    return "above";
  }
  return "within";
}

export function calculateSerumOsmolality(
  input: SerumOsmolalityInput,
): SerumOsmolalityCalculation {
  const schemaValid = validateInput(input);
  const fieldErrors = validationErrors(input, validateInput.errors ?? []);
  const requiredFields: readonly SerumOsmolalityField[] = [
    "sodium",
    "glucose",
    "bun",
  ];
  if (
    !schemaValid &&
    requiredFields.some((field) => fieldErrors[field] !== undefined)
  ) {
    return { kind: "invalid-required-input", fieldErrors };
  }

  const calculatedOsmolality = new CalculationDecimal(input.sodium)
    .times(2)
    .plus(new CalculationDecimal(input.glucose).dividedBy(18))
    .plus(new CalculationDecimal(input.bun).dividedBy("2.8"));
  const common = {
    kind: "valid" as const,
    calculatedOsmolality,
    rangeStatus: rangeStatus(calculatedOsmolality),
    fieldErrors,
  };

  if (
    input.measuredOsmolality.length === 0 ||
    fieldErrors.measuredOsmolality !== undefined
  ) {
    return common;
  }

  const measuredOsmolality = new CalculationDecimal(input.measuredOsmolality);
  return {
    ...common,
    measuredOsmolality,
    osmolalGap: measuredOsmolality.minus(calculatedOsmolality),
  };
}

export function formatSerumOsmolalityDecimal(value: Decimal): string {
  return value.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
}
