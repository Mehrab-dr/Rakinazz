import Decimal from "decimal.js";
import {
  fromCanonical,
  toCanonical,
  type Quantity,
} from "../registry/unitRegistry";

const CalculationDecimal = Decimal.clone({ precision: 40 });

export type EquationSex = "female" | "male";

export interface CkdEpi2021Input {
  readonly creatinine: Quantity<"creatinine">;
  readonly age: Quantity<"age">;
  readonly sex: EquationSex;
}

export interface EstimatedGfr {
  readonly value: Decimal;
  readonly unit: "mL/min/1.73 m²";
}

export function formatEstimatedGfr(value: Decimal): string {
  return value.toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(0);
}

export function parseCkdEpiAge(value: string): Decimal {
  if (value.length === 0) {
    throw new RangeError("Age is required.");
  }
  if (!/^\d+$/.test(value)) {
    throw new RangeError("Age must be a whole number of years.");
  }

  const ageYears = new CalculationDecimal(value);
  if (ageYears.lessThan(18) || ageYears.greaterThan(120)) {
    throw new RangeError("Age must be between 18 and 120 years, inclusive.");
  }
  return ageYears;
}

export function parseCkdEpiCreatinine(value: string): Decimal {
  if (value.length === 0) {
    throw new RangeError("Serum creatinine is required.");
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new RangeError(
      "Serum creatinine must contain digits and at most one decimal point, with no commas, spaces, exponents, or trailing text.",
    );
  }

  const creatinine = new CalculationDecimal(value);
  if (!creatinine.isFinite() || creatinine.lessThanOrEqualTo(0)) {
    throw new RangeError("Serum creatinine must be greater than zero.");
  }
  return creatinine;
}

export function calculateCkdEpi2021EgrCr({
  creatinine,
  age,
  sex,
}: CkdEpi2021Input): EstimatedGfr {
  if (sex !== "female" && sex !== "male") {
    throw new TypeError("Sex must be explicitly selected as female or male.");
  }

  const ageYears = parseCkdEpiAge(age.value.toString());
  if (toCanonical(age).lessThan(18) || toCanonical(age).greaterThan(120)) {
    throw new RangeError("Age must be between 18 and 120 years, inclusive.");
  }

  parseCkdEpiCreatinine(creatinine.value.toString());
  const serumCreatinineMgDl = new CalculationDecimal(
    fromCanonical(
      "creatinine",
      toCanonical(creatinine),
      "mg/dL",
    ).value.toString(),
  );
  if (
    serumCreatinineMgDl.lessThan("0.1") ||
    serumCreatinineMgDl.greaterThan("20.0")
  ) {
    throw new RangeError(
      "Serum creatinine must be between 0.1 and 20.0 mg/dL, inclusive.",
    );
  }

  const kappa = new CalculationDecimal(sex === "female" ? "0.7" : "0.9");
  const alpha = new CalculationDecimal(sex === "female" ? "-0.241" : "-0.302");
  const ratio = serumCreatinineMgDl.div(kappa);
  const lowerRatio = CalculationDecimal.min(ratio, 1);
  const upperRatio = CalculationDecimal.max(ratio, 1);
  const sexFactor = sex === "female" ? "1.012" : "1";
  const value = new CalculationDecimal(142)
    .times(lowerRatio.pow(alpha))
    .times(upperRatio.pow("-1.200"))
    .times(new CalculationDecimal("0.9938").pow(ageYears))
    .times(sexFactor);

  return { value, unit: "mL/min/1.73 m²" };
}
