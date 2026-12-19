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
import {
  calculateCkdEpi2021EgrCr,
  formatEstimatedGfr,
  parseCkdEpiAge,
  parseCkdEpiCreatinine,
  type EstimatedGfr,
} from "../engine/ckdEpi2021";
import {
  calculateEstimatedAverageGlucose,
  formatEstimatedAverageGlucose,
  parseEstimatedAverageGlucoseInput,
  type EstimatedAverageGlucose,
} from "../engine/estimatedAverageGlucose";
import {
  calculateEstimatedDueDate,
  type EstimatedDueDateResult,
} from "../engine/estimatedDueDate";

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
  const ckdEpiMode = calculator.id === "ckd-epi-2021-egfrcr";
  const eAgMode = calculator.id === "estimated-average-glucose";
  const eddMode = calculator.id === "estimated-due-date";
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>(
    (): Record<string, string> =>
    bmiMode ? { weight: "kg", height: "cm" } : {},
  );
  const [bmiResult, setBmiResult] = useState<AdultBmiResult>();
  const [egfrResult, setEgfrResult] = useState<EstimatedGfr>();
  const [eAgResult, setEAgResult] = useState<EstimatedAverageGlucose>();
  const [eddResult, setEddResult] = useState<EstimatedDueDateResult>();
  const [calculationError, setCalculationError] = useState("");

  function updateValue(id: string, value: string) {
    setValues((previous) => ({ ...previous, [id]: value }));
    setBmiResult(undefined);
    setEgfrResult(undefined);
    setEAgResult(undefined);
    setEddResult(undefined);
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
    setBmiResult(undefined);
    setEgfrResult(undefined);
    setEAgResult(undefined);
    setEddResult(undefined);
    setCalculationError("");
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bmiMode && !ckdEpiMode && !eAgMode && !eddMode) {
      return;
    }

    if (eddMode) {
      const lmp = values.lmp ?? "";
      const cycleLength = values["cycle-length"] ?? "";
      if (lmp.length === 0) {
        setCalculationError("Enter the first day of the last menstrual period.");
        setEddResult(undefined);
        return;
      }
      try {
        setEddResult(calculateEstimatedDueDate(lmp, cycleLength));
        setCalculationError("");
      } catch (error) {
        setEddResult(undefined);
        setCalculationError(
          error instanceof Error ? error.message : "Unable to calculate EDD.",
        );
      }
      return;
    }

    if (ckdEpiMode) {
      const creatinineValue = values.creatinine ?? "";
      const creatinineUnit = units.creatinine ?? "";
      const ageValue = values.age ?? "";
      const ageUnit = units.age ?? "";
      const selectedSex = values.sex ?? "";
      if (
        creatinineValue.length === 0 ||
        (creatinineUnit !== "mg/dL" && creatinineUnit !== "umol/L") ||
        ageValue.length === 0 ||
        ageUnit !== "year" ||
        (selectedSex !== "female" && selectedSex !== "male")
      ) {
        setCalculationError("Enter age and creatinine and select all units and sex.");
        setEgfrResult(undefined);
        return;
      }
      try {
        parseCkdEpiCreatinine(creatinineValue);
        parseCkdEpiAge(ageValue);
        setEgfrResult(
          calculateCkdEpi2021EgrCr({
            creatinine: {
              type: "creatinine",
              value: creatinineValue,
              unit: creatinineUnit,
            },
            age: { type: "age", value: ageValue, unit: "year" },
            sex: selectedSex,
          }),
        );
        setCalculationError("");
      } catch (error) {
        setEgfrResult(undefined);
        setCalculationError(
          error instanceof Error ? error.message : "Unable to calculate eGFR.",
        );
      }
      return;
    }

    if (eAgMode) {
      const hba1cValue = values.hba1c ?? "";
      if (hba1cValue.length === 0) {
        setCalculationError("Enter HbA1c in percent.");
        setEAgResult(undefined);
        return;
      }
      try {
        parseEstimatedAverageGlucoseInput(hba1cValue);
        setEAgResult(calculateEstimatedAverageGlucose(hba1cValue));
        setCalculationError("");
      } catch (error) {
        setEAgResult(undefined);
        setCalculationError(
          error instanceof Error ? error.message : "Unable to calculate eAG.",
        );
      }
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
      setBmiResult(undefined);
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
      setBmiResult(nextResult);
      setCalculationError("");
    } catch (error) {
      setBmiResult(undefined);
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
      <p>
        {eddMode ? "Method" : "Method version"}: {calculator.methodVersion}
      </p>
      {bmiMode && (
        <p>
          Adult BMI only (18 years and over). It is not valid for children.
          It is not a diagnosis. BMI may mislead with high muscle mass, oedema,
          pregnancy, or in people of different ethnic backgrounds.
          Interpret with clinical judgement.
        </p>
      )}
      {ckdEpiMode && (
        <p>
          Adult use only (18 years and above). This result is an estimate, not a
          diagnosis. Do not assign a CKD stage from this result alone; staging
          requires persistence and albuminuria assessment.
        </p>
      )}
      {eAgMode && (
        <p>
          eAG is an estimate derived from HbA1c, not a measured average glucose.
          Not a diagnosis. Interpret with the HbA1c result and clinical context.
          Adult use only.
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

          if (input.kind === "date") {
            const value = values[input.id] ?? "";
            return (
              <fieldset className="calculator-input" key={input.id}>
                <legend>{input.label}</legend>
                <label htmlFor={`${input.id}-value`}>{input.label}</label>
                <input
                  id={`${input.id}-value`}
                  type="date"
                  value={value}
                  required={input.required}
                  onChange={(event) => updateValue(input.id, event.currentTarget.value)}
                />
              </fieldset>
            );
          }

          if (input.kind === "text") {
            const value = values[input.id] ?? "";
            return (
              <fieldset className="calculator-input" key={input.id}>
                <legend>{input.label}</legend>
                <label htmlFor={`${input.id}-value`}>{input.label}</label>
                <input
                  id={`${input.id}-value`}
                  type="text"
                  inputMode={input.inputMode}
                  value={value}
                  required={input.required}
                  onChange={(event) => updateValue(input.id, event.currentTarget.value)}
                />
                {eddMode &&
                  input.id === "cycle-length" &&
                  value.length === 0 && <p>Assumed 28-day cycle.</p>}
              </fieldset>
            );
          }

          const value = values[input.id] ?? "";
          const unit = units[input.id] ?? "";
          const fixedPercent = eAgMode && input.id === "hba1c";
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
              {fixedPercent ? (
                <span aria-label="percent">%</span>
              ) : (
                <>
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
                </>
              )}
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
              {!fixedPercent && (
                <CanonicalInputEcho
                  input={input}
                  value={value}
                  unit={unit}
                  bmiMode={bmiMode}
                  additionalValue={values.heightInches ?? ""}
                  additionalUnit={units.heightInches ?? ""}
                />
              )}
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
        {(bmiMode || ckdEpiMode || eAgMode || eddMode) && (
          <button type="submit">
            {bmiMode
              ? "Calculate BMI"
              : ckdEpiMode
                ? "Calculate eGFR"
                : eAgMode
                  ? "Calculate eAG"
                  : "Calculate EDD"}
          </button>
        )}
      </form>
      {calculationError && (
        <p className="input-error" role="alert">{calculationError}</p>
      )}
      {bmiMode && bmiResult && (
        <div aria-live="polite">
          <p>WHO international cut-offs.</p>
          <p>
            BMI: <output>{formatAdultBmiDisplay(bmiResult.value)} kg/m²</output>
          </p>
          <p>Category: {bmiResult.band}</p>
          <p>
            Canonical inputs: {bmiResult.weightKg.toString()} kg,
            {" "}{bmiResult.heightCm.toString()} cm
          </p>
        </div>
      )}
      {ckdEpiMode && egfrResult && (
        <div aria-live="polite">
          <p>
            eGFR:{" "}
            <output>
              {formatEstimatedGfr(egfrResult.value)}{" "}
              {egfrResult.unit}
            </output>
          </p>
          <p>
            Inputs: age {values.age} years; sex {values.sex}; serum creatinine{" "}
            {values.creatinine} {resolveUnit("creatinine", units.creatinine).symbol}
          </p>
        </div>
      )}
      {eAgMode && eAgResult && (
        <div aria-live="polite">
          <p>HbA1c: {values.hba1c}%</p>
          <p>
            eAG:{" "}
            <output>{formatEstimatedAverageGlucose(eAgResult.mgDl)} mg/dL</output>
          </p>
          <p>
            eAG:{" "}
            <output>{formatEstimatedAverageGlucose(eAgResult.mmolL)} mmol/L</output>
          </p>
        </div>
      )}
      {eddMode && eddResult && (
        <div aria-live="polite">
          <p>Estimated date of delivery: {eddResult.eddWritten}</p>
          <p>ISO date: {eddResult.eddISO}</p>
          <p>LMP: {eddResult.lmpISO}</p>
          <p>Cycle length used: {eddResult.cycleLengthUsed} days</p>
          {eddResult.assumed28DayCycle && <p>Assumed 28-day cycle.</p>}
          {eddResult.adjustmentDays !== 0 && (
            <p>
              Cycle adjustment: {Math.abs(eddResult.adjustmentDays)} days{" "}
              {eddResult.adjustmentDays > 0 ? "added" : "subtracted"}.
            </p>
          )}
          <p>
            EDD is an estimate. Confirm with ultrasound or clinical assessment
            when appropriate.
          </p>
        </div>
      )}
      <p className="calculator-notice">
        Inputs remain in memory and are not saved.
      </p>
    </section>
  );
}
