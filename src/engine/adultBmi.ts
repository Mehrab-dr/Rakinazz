import Decimal from "decimal.js";
import { toCanonical, type Quantity } from "../registry/unitRegistry";

const CalculationDecimal = Decimal.clone({ precision: 40 });

export function calculateAdultBmi(
  weight: Quantity<"weight">,
  height: Quantity<"height">,
): Decimal {
  const weightKg = new CalculationDecimal(toCanonical(weight).toString());
  const heightMetres = new CalculationDecimal(toCanonical(height).toString());

  if (weightKg.lessThanOrEqualTo(0)) {
    throw new RangeError("Weight must be greater than zero.");
  }
  if (heightMetres.lessThanOrEqualTo(0)) {
    throw new RangeError("Height must be greater than zero.");
  }

  return weightKg.div(heightMetres.pow(2));
}
