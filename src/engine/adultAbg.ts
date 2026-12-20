import Ajv, { type ErrorObject } from "ajv";
import Decimal from "decimal.js";

const CalculationDecimal = Decimal.clone({ precision: 40 });
const decimalInputPattern = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

export interface AdultAbgInput {
  readonly pH: string;
  readonly paCO2: string;
  readonly hco3: string;
  readonly sodium: string;
  readonly chloride: string;
  readonly albumin: string;
}

export type AdultAbgField = keyof AdultAbgInput;
export type AdultAbgFieldErrors = Partial<Record<AdultAbgField, string>>;

export type AdultAbgPrimaryDisorder =
  | "metabolic-acidosis"
  | "respiratory-acidosis"
  | "metabolic-alkalosis"
  | "respiratory-alkalosis"
  | "none-detected"
  | "mixed-or-compensated";

export type AdultAbgPhStatus = "acidemia" | "alkalemia" | "normal-pH";
export type AnionGapCategory = "low" | "normal" | "high";

export interface AdultAbgWinterAssessment {
  readonly expected: Decimal;
  readonly lower: Decimal;
  readonly upper: Decimal;
  readonly measured: Decimal;
  readonly interpretation:
    | "below-expected"
    | "within-expected"
    | "above-expected";
}

export interface AdultAbgAnionGap {
  readonly value: Decimal;
  readonly corrected?: Decimal;
  readonly classification?: AnionGapCategory;
  readonly classificationUsesCorrectedValue: boolean;
}

export type AdultAbgCalculation =
  | {
      readonly kind: "invalid-required-input";
      readonly fieldErrors: AdultAbgFieldErrors;
    }
  | {
      readonly kind: "valid";
      readonly pHStatus: AdultAbgPhStatus;
      readonly primaryDisorder: AdultAbgPrimaryDisorder;
      readonly possibleMixedDisorder: boolean;
      readonly winterAssessment?: AdultAbgWinterAssessment;
      readonly anionGap?: AdultAbgAnionGap;
      readonly fieldErrors: AdultAbgFieldErrors;
    };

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
    return decimal.greaterThanOrEqualTo(range[0]) &&
      decimal.lessThanOrEqualTo(range[1]);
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

const validateInput = ajv.compile<AdultAbgInput>({
  type: "object",
  additionalProperties: false,
  required: ["pH", "paCO2", "hco3", "sodium", "chloride", "albumin"],
  properties: {
    pH: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["6.80", "7.80"],
    },
    paCO2: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["10", "100"],
    },
    hco3: {
      type: "string",
      pattern: decimalInputPattern.source,
      decimalRange: ["3", "45"],
    },
    sodium: optionalDecimal(["100", "180"]),
    chloride: optionalDecimal(["50", "140"]),
    albumin: optionalDecimal(["1.0", "6.0"]),
  },
});

const fieldLabels: Record<AdultAbgField, string> = {
  pH: "pH",
  paCO2: "PaCO2",
  hco3: "HCO3",
  sodium: "Sodium",
  chloride: "Chloride",
  albumin: "Albumin",
};

const fieldRanges: Record<AdultAbgField, string> = {
  pH: "6.80 to 7.80",
  paCO2: "10 to 100 mmHg",
  hco3: "3 to 45 mmol/L",
  sodium: "100 to 180 mmol/L",
  chloride: "50 to 140 mmol/L",
  albumin: "1.0 to 6.0 g/dL",
};

function isAdultAbgField(value: string): value is AdultAbgField {
  return Object.hasOwn(fieldLabels, value);
}

function fieldFromAjvError(error: ErrorObject): AdultAbgField | undefined {
  const property = error.instancePath.split("/").at(-1);
  return property && isAdultAbgField(property) ? property : undefined;
}

function validationErrors(
  input: AdultAbgInput,
  errors: readonly ErrorObject[],
): AdultAbgFieldErrors {
  const fieldErrors: AdultAbgFieldErrors = {};
  for (const error of errors) {
    const field = fieldFromAjvError(error);
    if (!field || fieldErrors[field]) {
      continue;
    }
    const value = input[field];
    fieldErrors[field] = value.trim().length === 0 && field !== "sodium" &&
        field !== "chloride" && field !== "albumin"
      ? `${fieldLabels[field]} is required.`
      : `Enter a valid ${fieldLabels[field]} from ${fieldRanges[field]}.`;
  }
  return fieldErrors;
}

export function calculateAnionGap(
  sodium: Decimal.Value,
  chloride: Decimal.Value,
  bicarbonate: Decimal.Value,
): Decimal {
  return new CalculationDecimal(sodium)
    .minus(new CalculationDecimal(chloride).plus(bicarbonate));
}

function classifyAnionGap(value: Decimal): AnionGapCategory {
  if (value.lessThan(8)) {
    return "low";
  }
  if (value.greaterThan(12)) {
    return "high";
  }
  return "normal";
}

function determinePrimaryDisorder(
  pH: Decimal,
  paCO2: Decimal,
  hco3: Decimal,
): {
  readonly pHStatus: AdultAbgPhStatus;
  readonly primaryDisorder: AdultAbgPrimaryDisorder;
  readonly possibleMixedDisorder: boolean;
} {
  const acidemia = pH.lessThan("7.35");
  const alkalemia = pH.greaterThan("7.45");
  const lowHco3 = hco3.lessThan(22);
  const highHco3 = hco3.greaterThan(26);
  const lowPaCO2 = paCO2.lessThan(35);
  const highPaCO2 = paCO2.greaterThan(45);
  const pHStatus: AdultAbgPhStatus = acidemia
    ? "acidemia"
    : alkalemia
      ? "alkalemia"
      : "normal-pH";

  if (!acidemia && !alkalemia) {
    return {
      pHStatus,
      primaryDisorder:
        !lowHco3 && !highHco3 && !lowPaCO2 && !highPaCO2
          ? "none-detected"
          : "mixed-or-compensated",
      possibleMixedDisorder: false,
    };
  }

  if (acidemia) {
    if (lowHco3) {
      return {
        pHStatus,
        primaryDisorder: "metabolic-acidosis",
        possibleMixedDisorder: highPaCO2,
      };
    }
    if (highPaCO2) {
      return {
        pHStatus,
        primaryDisorder: "respiratory-acidosis",
        possibleMixedDisorder: false,
      };
    }
  } else {
    if (highHco3) {
      return {
        pHStatus,
        primaryDisorder: "metabolic-alkalosis",
        possibleMixedDisorder: lowPaCO2,
      };
    }
    if (lowPaCO2) {
      return {
        pHStatus,
        primaryDisorder: "respiratory-alkalosis",
        possibleMixedDisorder: false,
      };
    }
  }

  return {
    pHStatus,
    primaryDisorder: "mixed-or-compensated",
    possibleMixedDisorder: false,
  };
}

export function calculateAdultAbg(input: AdultAbgInput): AdultAbgCalculation {
  const schemaValid = validateInput(input);
  const fieldErrors = validationErrors(input, validateInput.errors ?? []);
  const requiredFields: readonly AdultAbgField[] = ["pH", "paCO2", "hco3"];
  if (
    !schemaValid &&
    requiredFields.some((field) => fieldErrors[field] !== undefined)
  ) {
    return { kind: "invalid-required-input", fieldErrors };
  }

  const pH = new CalculationDecimal(input.pH);
  const paCO2 = new CalculationDecimal(input.paCO2);
  const hco3 = new CalculationDecimal(input.hco3);
  const primary = determinePrimaryDisorder(pH, paCO2, hco3);
  const fieldErrorsWithCrossField = { ...fieldErrors };

  const sodiumEntered = input.sodium.length > 0;
  const chlorideEntered = input.chloride.length > 0;
  if (sodiumEntered !== chlorideEntered) {
    const missingField = sodiumEntered ? "chloride" : "sodium";
    fieldErrorsWithCrossField[missingField] =
      "Enter sodium and chloride together, or leave both blank.";
  }

  let winterAssessment: AdultAbgWinterAssessment | undefined;
  let possibleMixedDisorder = primary.possibleMixedDisorder;
  if (primary.primaryDisorder === "metabolic-acidosis") {
    const expected = hco3.times("1.5").plus(8);
    const lower = expected.minus(2);
    const upper = expected.plus(2);
    const interpretation = paCO2.lessThan(lower)
      ? "below-expected"
      : paCO2.greaterThan(upper)
        ? "above-expected"
        : "within-expected";
    winterAssessment = { expected, lower, upper, measured: paCO2, interpretation };
    if (interpretation !== "within-expected") {
      possibleMixedDisorder = true;
    }
  }

  let anionGap: AdultAbgAnionGap | undefined;
  const sodiumValid = input.sodium.length > 0 && !fieldErrorsWithCrossField.sodium;
  const chlorideValid =
    input.chloride.length > 0 && !fieldErrorsWithCrossField.chloride;
  if (sodiumValid && chlorideValid) {
    const value = calculateAnionGap(input.sodium, input.chloride, hco3);
    const albuminWasEntered = input.albumin.length > 0;
    const albuminValid =
      albuminWasEntered && fieldErrorsWithCrossField.albumin === undefined;
    const corrected = albuminValid
      ? value.plus(
          new CalculationDecimal("2.5").times(
            new CalculationDecimal("4.0").minus(input.albumin),
          ),
        )
      : undefined;
    const classifiedValue = corrected ?? value;
    anionGap = {
      value,
      ...(corrected === undefined ? {} : { corrected }),
      ...(primary.primaryDisorder === "metabolic-acidosis"
        ? { classification: classifyAnionGap(classifiedValue) }
        : {}),
      classificationUsesCorrectedValue:
        primary.primaryDisorder === "metabolic-acidosis" &&
        corrected !== undefined,
    };
  }

  return {
    kind: "valid",
    ...primary,
    possibleMixedDisorder,
    ...(winterAssessment === undefined ? {} : { winterAssessment }),
    ...(anionGap === undefined ? {} : { anionGap }),
    fieldErrors: fieldErrorsWithCrossField,
  };
}

export function formatAdultAbgDecimal(value: Decimal): string {
  return value.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
}
