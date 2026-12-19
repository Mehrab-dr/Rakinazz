import { useState, type FormEvent } from "react";
import type {
  CalculatorDefinition,
  QuantityCalculatorInputDefinition,
} from "../registry/calculatorDefinition";
import {
  fromCanonical,
  normalizeQuantity,
  resolveUnit,
  type CanonicalQuantity,
  type QuantityType,
} from "../registry/unitRegistry";
import {
  adultBmiHeightFromFeetAndInches,
  calculateAdultBmi,
  calculateAdultBmiFromFeetAndInches,
  formatAdultBmiDisplay,
  parseAdultBmiInput,
  type AdultBmiResult,
} from "../engine/adultBmi";

interface CalculatorScreenProps {
  readonly calculator: CalculatorDefinition;
  readonly onBack: () => void;
}

const decimalInputPattern = /^\d+(?:\.\d+)?$/;

function CanonicalInputEcho({
  input,
  value,
  unit,
  bmiMode,
  additionalValue,
  additionalUnit,
}: {
  input: QuantityCalculatorInputDefinition;
  value: string;
  unit: string;
  bmiMode: boolean;
  additionalValue: string;
  additionalUnit: string;
}) {
  if (value.length === 0) {
    return <p className="canonical-echo">Enter a value to see its canonical input.</p>;
  }
  if (!decimalInputPattern.test(value)) {
    return <p className="input-error" role="alert">Enter a valid numeric value.</p>;
  }
  if (unit.length === 0) {
    return <p className="canonical-echo">Select a unit to see its canonical input.</p>;
  }
  if (bmiMode && input.quantity === "height" && unit === "ft") {
    if (additionalUnit.length === 0) {
      return <p className="canonical-echo">Select the inches unit to see the canonical input.</p>;
    }
    if (additionalUnit !== "in") {
      return <p className="input-error" role="alert">Select inches for the additional height.</p>;
    }
  }

  let canonical: CanonicalQuantity<QuantityType> | undefined;
  let conversionError = "";
  try {
    if (bmiMode && input.quantity === "height" && unit === "ft") {
      canonical = {
        type: "height",
        unit: "m",
        value: adultBmiHeightFromFeetAndInches(value, additionalValue),
      };
    } else {
      canonical = normalizeQuantity(input.quantity, value, unit);
    }
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) {
      conversionError = error.message;
    } else {
      throw error;
    }
  }
  if (conversionError.length > 0) {
    return <p className="input-error" role="alert">{conversionError}</p>;
  }
  if (canonical === undefined) {
    throw new Error("Canonical input could not be calculated.");
  }
  const lowerBound = input.plausibilityBounds?.minimum;
  const upperBound = input.plausibilityBounds?.maximum;
  const outsideBounds =
    (lowerBound !== undefined && canonical.value.lessThan(lowerBound)) ||
    (upperBound !== undefined && canonical.value.greaterThan(upperBound));
  const canonicalSymbol = resolveUnit(canonical.type, canonical.unit).symbol;
  const echo =
    bmiMode && canonical.type === "height"
      ? (() => {
          const cm = fromCanonical("height", canonical.value, "cm");
          return `${cm.value.toString()} ${resolveUnit("height", "cm").symbol}`;
        })()
      : `${canonical.value.toString()} ${canonicalSymbol}`;

  return (
    <>
      <p className="canonical-echo" aria-live="polite">
        Canonical input: <output>{echo}</output>
      </p>
      {outsideBounds && (
        <p className="input-warning" role="status">
          This value is outside the configured plausibility bounds.
        </p>
      )}
    </>
  );
}

export function CalculatorScreen({ calculator, onBack }: CalculatorScreenProps) {
  const bmiMode = calculator.id === "adult-bmi";
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>(
    (): Record<string, string> =>
    bmiMode ? { weight: "kg", height: "cm" } : {},
  );
  const [result, setResult] = useState<AdultBmiResult>();
  const [calculationError, setCalculationError] = useState("");

  function updateValue(id: string, value: string) {
    setValues((previous) => ({ ...previous, [id]: value }));
    setResult(undefined);
    setCalculationError("");
  }

  function updateUnit(id: string, unit: string) {
    setUnits((previous) =>
      id === "height"
        ? { ...previous, [id]: unit, heightInches: "" }
        : { ...previous, [id]: unit },
    );
    if (id === "height") {
      setValues((previous) => ({ ...previous, heightInches: "" }));
    }
    setResult(undefined);
    setCalculationError("");
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bmiMode) {
      return;
    }

    const weightValue = values.weight ?? "";
    const heightValue = values.height ?? "";
    const weightUnit = units.weight ?? "";
    const heightUnit = units.height ?? "";
    if (
      weightValue.length === 0 ||
      heightValue.length === 0 ||
      weightUnit.length === 0 ||
      heightUnit.length === 0 ||
      (heightUnit === "ft" &&
        ((values.heightInches ?? "").length === 0 ||
          units.heightInches !== "in"))
    ) {
      setCalculationError(
        heightUnit === "ft"
          ? "Enter a weight and a height in feet and inches and select the units."
          : "Enter a weight and height and select both units.",
      );
      setResult(undefined);
      return;
    }
    try {
      const parsedWeight = parseAdultBmiInput(weightValue, "Weight");
      const weightKg = normalizeQuantity("weight", parsedWeight, weightUnit);
      const nextResult =
        heightUnit === "ft"
          ? calculateAdultBmiFromFeetAndInches(
              { type: "weight", value: weightKg.value, unit: "kg" },
              heightValue,
              values.heightInches ?? "",
            )
          : calculateAdultBmi(
              { type: "weight", value: weightKg.value, unit: "kg" },
              {
                type: "height",
                value: normalizeQuantity(
                  "height",
                  parseAdultBmiInput(heightValue, "Height"),
                  heightUnit,
                ).value,
                unit: "m",
              },
            );
      setResult(nextResult);
      setCalculationError("");
    } catch (error) {
      setResult(undefined);
      setCalculationError(
        error instanceof Error ? error.message : "Unable to calculate BMI.",
      );
    }
  }

  return (
    <section className="calculator-screen" aria-labelledby="calculator-title">
      <button type="button" className="back-button" onClick={onBack}>
        Back to calculators
      </button>
      <h2 id="calculator-title">{calculator.name}</h2>
      <p>Method version: {calculator.methodVersion}</p>
      {bmiMode && (
        <p>
          Adult BMI only (18 years and over). It is not valid for children.
          It is not a diagnosis. BMI may mislead with high muscle mass, oedema,
          pregnancy, or in people of different ethnic backgrounds.
          Interpret with clinical judgement.
        </p>
      )}
      <ul className="safety-warnings" aria-label="Safety warnings">
        {calculator.safetyWarnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>

      <form onSubmit={calculate}>
        {calculator.inputs.map((input) => {
          if (input.kind === "choice") {
            const value = values[input.id] ?? "";
            return (
              <fieldset className="calculator-input" key={input.id}>
                <legend>{input.label}</legend>
                <label htmlFor={`${input.id}-choice`}>{input.label}</label>
                <select
                  id={`${input.id}-choice`}
                  value={value}
                  required
                  onChange={(event) => updateValue(input.id, event.currentTarget.value)}
                >
                  <option value="" disabled>
                    Select an option
                  </option>
                  {input.options.map((option) => (
                    <option value={option.value} key={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>
            );
          }

          const value = values[input.id] ?? "";
          const unit = units[input.id] ?? "";
          return (
            <fieldset className="calculator-input" key={input.id}>
              <legend>{input.label}</legend>
              <label htmlFor={`${input.id}-value`}>
                {bmiMode && input.id === "height" && unit === "ft" ? "Feet" : "Value"}
              </label>
              <input
                id={`${input.id}-value`}
                type="text"
                inputMode="decimal"
                value={value}
                onChange={(event) => updateValue(input.id, event.currentTarget.value)}
              />
              <label htmlFor={`${input.id}-unit`}>Unit</label>
              <select
                id={`${input.id}-unit`}
                value={unit}
                required
                onChange={(event) => updateUnit(input.id, event.currentTarget.value)}
              >
                <option value="" disabled>
                  Select a unit
                </option>
                {input.units.map((unitId) => (
                  <option value={unitId} key={unitId}>
                    {bmiMode && input.id === "height" && unitId === "ft"
                      ? "ft + in"
                      : resolveUnit(input.quantity, unitId).symbol}
                  </option>
                ))}
              </select>
              {bmiMode && input.id === "height" && unit === "ft" && (
                <>
                  <label htmlFor="height-inches-value">Inches</label>
                  <input
                    id="height-inches-value"
                    type="text"
                    inputMode="decimal"
                    value={values.heightInches ?? ""}
                    onChange={(event) =>
                      updateValue("heightInches", event.currentTarget.value)
                    }
                  />
                  <label htmlFor="height-inches-unit">Inches unit</label>
                  <select
                    id="height-inches-unit"
                    value={units.heightInches ?? ""}
                    required
                    onChange={(event) =>
                      updateUnit("heightInches", event.currentTarget.value)
                    }
                  >
                    <option value="" disabled>
                      Select a unit
                    </option>
                    <option value="in">in</option>
                  </select>
                </>
              )}
              <CanonicalInputEcho
                input={input}
                value={value}
                unit={unit}
                bmiMode={bmiMode}
                additionalValue={values.heightInches ?? ""}
                additionalUnit={units.heightInches ?? ""}
              />
              {input.plausibilityBounds?.minimum !== undefined && (
                <p className="plausibility-bound">
                  Minimum: {bmiMode && input.quantity === "height"
                    ? "50"
                    : input.plausibilityBounds.minimum}{" "}
                  {bmiMode && input.quantity === "height"
                    ? "cm"
                    : input.plausibilityBounds.unit}
                </p>
              )}
              {input.plausibilityBounds?.maximum !== undefined && (
                <p className="plausibility-bound">
                  Maximum: {bmiMode && input.quantity === "height"
                    ? "275"
                    : input.plausibilityBounds.maximum}{" "}
                  {bmiMode && input.quantity === "height"
                    ? "cm"
                    : input.plausibilityBounds.unit}
                </p>
              )}
            </fieldset>
          );
        })}
        {bmiMode && <button type="submit">Calculate BMI</button>}
      </form>
      {calculationError && (
        <p className="input-error" role="alert">{calculationError}</p>
      )}
      {bmiMode && result && (
        <div aria-live="polite">
          <p>WHO international cut-offs.</p>
          <p>
            BMI: <output>{formatAdultBmiDisplay(result.value)} kg/m²</output>
          </p>
          <p>Category: {result.band}</p>
          <p>
            Canonical inputs: {result.weightKg.toString()} kg,
            {" "}{result.heightCm.toString()} cm
          </p>
        </div>
      )}
      <p className="calculator-notice">
        Inputs remain in memory and are not saved.
      </p>
    </section>
  );
}
