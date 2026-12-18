import Decimal from "decimal.js";
import {
  fromCanonical,
  normalizeQuantity,
  toCanonical,
  type CanonicalQuantity,
  type ConvertedQuantity,
  type Quantity,
} from "../registry/unitRegistry";

const CalculationDecimal = Decimal.clone({ precision: 40 });

export interface EstimatedAverageGlucose {
  readonly canonical: CanonicalQuantity<"glucose">;
  readonly conventional: ConvertedQuantity<"glucose">;
}

export function calculateEstimatedAverageGlucose(
  hba1c: Quantity<"hba1c">,
): EstimatedAverageGlucose {
  const hba1cPercent = new CalculationDecimal(
    fromCanonical("hba1c", toCanonical(hba1c), "%").value.toString(),
  );
  if (hba1cPercent.lessThanOrEqualTo(0)) {
    throw new RangeError("HbA1c must be greater than zero.");
  }

  const conventionalMgDl = hba1cPercent.times("28.7").minus("46.7");
  const canonical = normalizeQuantity(
    "glucose",
    conventionalMgDl,
    "mg/dL",
  );

  return {
    canonical,
    conventional: fromCanonical("glucose", canonical.value, "mg/dL"),
  };
}
