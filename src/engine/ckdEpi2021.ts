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

export function calculateCkdEpi2021EgrCr({
  creatinine,
  age,
  sex,
}: CkdEpi2021Input): EstimatedGfr {
  if (sex !== "female" && sex !== "male") {
    throw new TypeError("Sex must be explicitly selected as female or male.");
  }

  const ageYears = new CalculationDecimal(toCanonical(age).toString());
  if (ageYears.lessThan(18)) {
    throw new RangeError("CKD-EPI 2021 eGFRcr is for adults aged 18 years or older.");
  }

  const serumCreatinineMgDl = new CalculationDecimal(
    fromCanonical(
      "creatinine",
      toCanonical(creatinine),
      "mg/dL",
    ).value.toString(),
  );
  if (serumCreatinineMgDl.lessThanOrEqualTo(0)) {
    throw new RangeError("Serum creatinine must be greater than zero.");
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
