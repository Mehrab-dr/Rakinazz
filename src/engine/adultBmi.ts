import Decimal from "decimal.js";
import {
  normalizeQuantity,
  toCanonical,
  type Quantity,
} from "../registry/unitRegistry";

const CalculationDecimal = Decimal.clone({ precision: 40 });

export type AdultBmiBand =
  | "Underweight"
  | "Normal weight"
  | "Pre-obesity"
  | "Obesity class I"
  | "Obesity class II"
  | "Obesity class III";

export interface AdultBmiResult {
  readonly value: Decimal;
  readonly band: AdultBmiBand;
  readonly weightKg: Decimal;
  readonly heightMetres: Decimal;
  readonly heightCm: Decimal;
}

export function formatAdultBmiDisplay(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_DOWN).toFixed(2);
}

export function parseAdultBmiInput(
  value: string,
  label: "Weight" | "Height",
): Decimal {
  if (value.length === 0) {
    throw new RangeError(`${label} is required.`);
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new RangeError(
      `${label} must contain digits and at most one decimal point, with no commas, spaces, exponents, or trailing text.`,
    );
  }
  const parsed = new CalculationDecimal(value);
  if (!parsed.isFinite() || parsed.lessThanOrEqualTo(0)) {
    throw new RangeError(`${label} must be greater than zero.`);
  }
  return parsed;
}

export function parseAdultBmiInchesInput(value: string): Decimal {
  if (value.length === 0) {
    throw new RangeError("Inches is required.");
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new RangeError(
      "Inches must contain digits and at most one decimal point, with no commas, spaces, exponents, or trailing text.",
    );
  }

  const parsed = new CalculationDecimal(value);
  if (!parsed.isFinite() || parsed.isNegative() || parsed.greaterThanOrEqualTo(12)) {
    throw new RangeError("Inches must be from 0 to less than 12 when entered with feet.");
  }
  return parsed;
}

export function adultBmiHeightFromFeetAndInches(
  feetValue: string,
  inchesValue: string,
): Decimal {
  const feet = parseAdultBmiInput(feetValue, "Height");
  const inches = parseAdultBmiInchesInput(inchesValue);
  return new CalculationDecimal(
    normalizeQuantity("height", feet, "ft").value.toString(),
  ).plus(normalizeQuantity("height", inches, "in").value);
}

export function classifyAdultBmi(value: Decimal): AdultBmiBand {
  if (value.lessThan("18.5")) {
    return "Underweight";
  }
  if (value.lessThan("25")) {
    return "Normal weight";
  }
  if (value.lessThan("30")) {
    return "Pre-obesity";
  }
  if (value.lessThan("35")) {
    return "Obesity class I";
  }
  if (value.lessThan("40")) {
    return "Obesity class II";
  }
  return "Obesity class III";
}

export function calculateAdultBmi(
  weight: Quantity<"weight">,
  height: Quantity<"height">,
): AdultBmiResult {
  const weightKg = new CalculationDecimal(toCanonical(weight).toString());
  const heightMetres = new CalculationDecimal(toCanonical(height).toString());

  if (!weightKg.isFinite() || weightKg.lessThanOrEqualTo(0)) {
    throw new RangeError("Weight must be a positive, finite number.");
  }
  if (!heightMetres.isFinite() || heightMetres.lessThanOrEqualTo(0)) {
    throw new RangeError("Height must be a positive, finite number.");
  }
  if (weightKg.lessThan("20") || weightKg.greaterThan("650")) {
    throw new RangeError("Weight must be between 20 and 650 kg, inclusive.");
  }
  const heightCm = heightMetres.times("100");
  if (heightCm.lessThan("50") || heightCm.greaterThan("275")) {
    throw new RangeError("Height must be between 50 and 275 cm, inclusive.");
  }

  const value = weightKg.div(heightMetres.pow(2));
  return {
    value,
    band: classifyAdultBmi(value),
    weightKg,
    heightMetres,
    heightCm,
  };
}

export function calculateAdultBmiFromFeetAndInches(
  weight: Quantity<"weight">,
  feetValue: string,
  inchesValue: string,
): AdultBmiResult {
  const heightMetres = adultBmiHeightFromFeetAndInches(feetValue, inchesValue);
  return calculateAdultBmi(
    weight,
    { type: "height", value: heightMetres, unit: "m" },
  );
}
