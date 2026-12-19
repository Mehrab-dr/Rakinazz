import Decimal from "decimal.js";
import {
  type Quantity,
} from "../registry/unitRegistry";

const CalculationDecimal = Decimal.clone({ precision: 40 });

export interface EstimatedAverageGlucose {
  readonly mgDl: Decimal;
  readonly mmolL: Decimal;
  readonly hba1cPercent: Decimal;
}

const Hba1cPercent = /^\d+(?:\.\d)?$/;

export function parseEstimatedAverageGlucoseInput(value: string): Decimal {
  if (value.length === 0) {
    throw new RangeError("HbA1c is required.");
  }
  if (!Hba1cPercent.test(value)) {
    throw new RangeError(
      "HbA1c must be a number with at most one decimal place and no commas, spaces, exponents, or trailing text.",
    );
  }

  const percent = new CalculationDecimal(value);
  if (percent.lessThan("4.0") || percent.greaterThan("14.0")) {
    throw new RangeError("HbA1c must be between 4.0% and 14.0%, inclusive.");
  }
  return percent;
}

export function formatEstimatedAverageGlucose(value: Decimal): string {
  return value.toDecimalPlaces(1, Decimal.ROUND_DOWN).toFixed(1);
}

export function calculateEstimatedAverageGlucose(
  hba1c: Quantity<"hba1cPercent">,
): EstimatedAverageGlucose {
  if (hba1c.unit !== "%") {
    throw new TypeError("Select HbA1c in percent (%).");
  }
  const hba1cPercent = parseEstimatedAverageGlucoseInput(hba1c.value.toString());

  const mgDl = hba1cPercent.times("28.7").minus("46.7");
  const mmolL = mgDl.div("18.0182");

  return {
    mgDl,
    mmolL,
    hba1cPercent,
  };
}
