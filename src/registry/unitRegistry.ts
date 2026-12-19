import Decimal from "decimal.js";

const UnitDecimal = Decimal.clone({ precision: 40 });

export type UnitDefinition = {
  readonly symbol: string;
  readonly toCanonicalFactor: string;
  readonly toCanonicalOffset: string;
  readonly displayPrecision: number;
};

export type QuantityDefinition = {
  readonly label: string;
  readonly canonicalUnit: string;
  readonly units: Readonly<Record<string, UnitDefinition>>;
};

export const unitRegistry = {
  creatinine: {
    label: "Creatinine",
    canonicalUnit: "umol/L",
    units: {
      "umol/L": {
        symbol: "µmol/L",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
      "mg/dL": {
        symbol: "mg/dL",
        toCanonicalFactor: "88.4",
        toCanonicalOffset: "0",
        displayPrecision: 2,
      },
    },
  },
  glucose: {
    label: "Glucose",
    canonicalUnit: "mmol/L",
    units: {
      "mmol/L": {
        symbol: "mmol/L",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
      "mg/dL": {
        symbol: "mg/dL",
        toCanonicalFactor: "0.0555",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
    },
  },
  urea: {
    label: "Urea",
    canonicalUnit: "mmol/L",
    units: {
      "mmol/L": {
        symbol: "mmol/L",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
      "mg/dL": {
        symbol: "mg/dL",
        toCanonicalFactor: "0.1665",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
    },
  },
  hba1c: {
    label: "HbA1c",
    canonicalUnit: "mmol/mol",
    units: {
      "mmol/mol": {
        symbol: "mmol/mol",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
      "%": {
        symbol: "%",
        toCanonicalFactor: "10.929",
        toCanonicalOffset: "-23.49735",
        displayPrecision: 1,
      },
    },
  },
  hba1cPercent: {
    label: "HbA1c",
    canonicalUnit: "%",
    units: {
      "%": {
        symbol: "%",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
    },
  },
  age: {
    label: "Age",
    canonicalUnit: "year",
    units: {
      year: {
        symbol: "years",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
    },
  },
  weight: {
    label: "Weight",
    canonicalUnit: "kg",
    units: {
      kg: {
        symbol: "kg",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
      lb: {
        symbol: "lb",
        toCanonicalFactor: "0.45359237",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
    },
  },
  height: {
    label: "Height",
    canonicalUnit: "m",
    units: {
      m: {
        symbol: "m",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 2,
      },
      cm: {
        symbol: "cm",
        toCanonicalFactor: "0.01",
        toCanonicalOffset: "0",
        displayPrecision: 0,
      },
      in: {
        symbol: "in",
        toCanonicalFactor: "0.0254",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
      ft: {
        symbol: "ft",
        toCanonicalFactor: "0.3048",
        toCanonicalOffset: "0",
        displayPrecision: 2,
      },
    },
  },
  temperature: {
    label: "Temperature",
    canonicalUnit: "degC",
    units: {
      degC: {
        symbol: "°C",
        toCanonicalFactor: "1",
        toCanonicalOffset: "0",
        displayPrecision: 1,
      },
      degF: {
        symbol: "°F",
        toCanonicalFactor: "0.5555555555555555555555555555555555555556",
        toCanonicalOffset: "-17.77777777777777777777777777777777777778",
        displayPrecision: 1,
      },
      K: {
        symbol: "K",
        toCanonicalFactor: "1",
        toCanonicalOffset: "-273.15",
        displayPrecision: 2,
      },
    },
  },
} as const satisfies Record<string, QuantityDefinition>;

export type QuantityType = keyof typeof unitRegistry;
export type UnitId<Q extends QuantityType> = Q extends QuantityType
  ? keyof (typeof unitRegistry)[Q]["units"] & string
  : never;
export type Quantity<Q extends QuantityType = QuantityType> = {
  readonly type: Q;
  readonly value: Decimal.Value;
  readonly unit: UnitId<Q>;
};
export type ConvertedQuantity<Q extends QuantityType> = Omit<Quantity<Q>, "value"> & {
  readonly value: Decimal;
};

export type CanonicalUnit<Q extends QuantityType> = (typeof unitRegistry)[Q]["canonicalUnit"];
export type CanonicalQuantity<Q extends QuantityType = QuantityType> = {
  readonly type: Q;
  readonly value: Decimal;
  readonly unit: CanonicalUnit<Q>;
};

export const ROUND_TRIP_RELATIVE_TOLERANCE = "1e-30";

function asDecimal(value: Decimal.Value): Decimal {
  let decimal: Decimal;
  try {
    decimal = new UnitDecimal(value);
  } catch (error) {
    throw new TypeError("Quantity values must be valid decimal numbers.", {
      cause: error,
    });
  }
  if (!decimal.isFinite()) {
    throw new TypeError("Quantity values must be finite numbers.");
  }
  return decimal;
}

export function resolveUnit(
  quantity: QuantityType,
  unitId: string | undefined,
): UnitDefinition {
  if (typeof unitId !== "string" || unitId.length === 0) {
    throw new TypeError(`An explicit unit is required for ${quantity}.`);
  }

  const unit = Object.entries(unitRegistry[quantity].units).find(
    ([id]) => id === unitId,
  )?.[1];

  if (unit === undefined) {
    throw new RangeError(`Unknown unit "${unitId}" for ${quantity}.`);
  }

  return unit;
}

export function canonicalUnitFor<Q extends QuantityType>(
  quantity: Q,
): CanonicalUnit<Q> {
  return unitRegistry[quantity].canonicalUnit;
}

export function normalizeQuantity<Q extends QuantityType>(
  type: Q,
  value: Decimal.Value,
  unitId: string,
): CanonicalQuantity<Q> {
  const unit = resolveUnit(type, unitId);
  return {
    type,
    value: asDecimal(value)
      .mul(unit.toCanonicalFactor)
      .plus(unit.toCanonicalOffset),
    unit: canonicalUnitFor(type),
  };
}

export function toCanonical<Q extends QuantityType>(
  quantity: Quantity<Q>,
): Decimal {
  return normalizeQuantity(
    quantity.type,
    quantity.value,
    quantity.unit,
  ).value;
}

export function fromCanonical<Q extends QuantityType>(
  type: Q,
  value: Decimal.Value,
  unitId: UnitId<Q>,
): ConvertedQuantity<Q> {
  const unit = resolveUnit(type, unitId);
  return {
    type,
    value: asDecimal(value).minus(unit.toCanonicalOffset).div(unit.toCanonicalFactor),
    unit: unitId,
  };
}

export function convert<Q extends QuantityType>(
  quantity: Quantity<Q>,
  targetUnit: UnitId<Q>,
): ConvertedQuantity<Q> {
  return fromCanonical(quantity.type, toCanonical(quantity), targetUnit);
}
