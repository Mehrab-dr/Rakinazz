import { useState } from "react";
import type {
  CalculatorDefinition,
  QuantityCalculatorInputDefinition,
} from "../registry/calculatorDefinition";
import {
  normalizeQuantity,
  resolveUnit,
  type CanonicalQuantity,
  type QuantityType,
} from "../registry/unitRegistry";

interface CalculatorScreenProps {
  readonly calculator: CalculatorDefinition;
  readonly onBack: () => void;
}

const decimalInputPattern = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i;

function CanonicalInputEcho({
  input,
  value,
  unit,
}: {
  input: QuantityCalculatorInputDefinition;
  value: string;
  unit: string;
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

  let canonical: CanonicalQuantity<QuantityType>;
  try {
    canonical = normalizeQuantity(input.quantity, value, unit);
  } catch (error) {
    if (error instanceof TypeError) {
      return <p className="input-error" role="alert">{error.message}</p>;
    }
    throw error;
  }
  const lowerBound = input.plausibilityBounds?.minimum;
  const upperBound = input.plausibilityBounds?.maximum;
  const outsideBounds =
    (lowerBound !== undefined && canonical.value.lessThan(lowerBound)) ||
    (upperBound !== undefined && canonical.value.greaterThan(upperBound));
  const canonicalSymbol = resolveUnit(canonical.type, canonical.unit).symbol;

  return (
    <>
      <p className="canonical-echo" aria-live="polite">
        Canonical input: <output>{canonical.value.toString()} {canonicalSymbol}</output>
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
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});

  function updateValue(id: string, value: string) {
    setValues((previous) => ({ ...previous, [id]: value }));
  }

  function updateUnit(id: string, unit: string) {
    setUnits((previous) => ({ ...previous, [id]: unit }));
  }

  return (
    <section className="calculator-screen" aria-labelledby="calculator-title">
      <button type="button" className="back-button" onClick={onBack}>
        Back to calculators
      </button>
      <h2 id="calculator-title">{calculator.name}</h2>
      <p>Method version: {calculator.methodVersion}</p>
      <ul className="safety-warnings" aria-label="Safety warnings">
        {calculator.safetyWarnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>

      <form onSubmit={(event) => event.preventDefault()}>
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
              <label htmlFor={`${input.id}-value`}>Value</label>
              <input
                id={`${input.id}-value`}
                type="number"
                step="any"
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
                    {resolveUnit(input.quantity, unitId).symbol}
                  </option>
                ))}
              </select>
              <CanonicalInputEcho input={input} value={value} unit={unit} />
              {input.plausibilityBounds?.minimum !== undefined && (
                <p className="plausibility-bound">
                  Minimum: {input.plausibilityBounds.minimum} {input.plausibilityBounds.unit}
                </p>
              )}
              {input.plausibilityBounds?.maximum !== undefined && (
                <p className="plausibility-bound">
                  Maximum: {input.plausibilityBounds.maximum} {input.plausibilityBounds.unit}
                </p>
              )}
            </fieldset>
          );
        })}
      </form>
      <p className="calculator-notice">
        Inputs remain in memory and are not saved.
      </p>
    </section>
  );
}
