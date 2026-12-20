import { useState, type FormEvent } from "react";
import {
  calculateAdultAbg,
  formatAdultAbgDecimal,
  type AdultAbgCalculation,
  type AdultAbgField,
  type AdultAbgInput,
} from "../engine/adultAbg";
import { adultAbgMessages } from "../engine/adultAbgMessages";
import type { CalculatorDefinition } from "../registry/calculatorDefinition";

const emptyInput: AdultAbgInput = {
  pH: "",
  paCO2: "",
  hco3: "",
  sodium: "",
  chloride: "",
  albumin: "",
};

const inputFieldOrder: readonly AdultAbgField[] = [
  "pH",
  "paCO2",
  "hco3",
  "sodium",
  "chloride",
  "albumin",
];
const definitionInputIds: Readonly<Record<AdultAbgField, string>> = {
  pH: "ph",
  paCO2: "paco2",
  hco3: "hco3",
  sodium: "sodium",
  chloride: "chloride",
  albumin: "albumin",
};

function pHStatusLabel(status: Extract<
  AdultAbgCalculation,
  { kind: "valid" }
>["pHStatus"]): string {
  switch (status) {
    case "acidemia":
      return "Acidemia";
    case "alkalemia":
      return "Alkalemia";
    case "normal-pH":
      return "Normal pH";
  }
}

function primaryDisorderLabel(disorder: Extract<
  AdultAbgCalculation,
  { kind: "valid" }
>["primaryDisorder"]): string {
  switch (disorder) {
    case "metabolic-acidosis":
      return "Metabolic acidosis";
    case "respiratory-acidosis":
      return "Respiratory acidosis";
    case "metabolic-alkalosis":
      return "Metabolic alkalosis";
    case "respiratory-alkalosis":
      return "Respiratory alkalosis";
    case "none-detected":
      return "No primary acid-base disorder detected";
    case "mixed-or-compensated":
      return "Mixed or compensated disorder";
  }
}

function categoryLabel(
  category: NonNullable<
    Extract<AdultAbgCalculation, { kind: "valid" }>["anionGap"]
  >["classification"],
): string {
  switch (category) {
    case "low":
      return "Low anion gap — interpret with caution";
    case "normal":
      return "Normal anion gap";
    case "high":
      return "High anion gap";
    case undefined:
      return "";
  }
}

type ValidAdultAbgCalculation = Extract<
  AdultAbgCalculation,
  { kind: "valid" }
>;

function SafetyNotes({ hasAnionGap = false }: { readonly hasAnionGap?: boolean }) {
  return (
    <ul className="safety-warnings" aria-label="Safety notes">
      {adultAbgMessages.safetyNotes.map((note) => (
        <li key={note}>{note}</li>
      ))}
      {hasAnionGap && <li>{adultAbgMessages.anionGapSafetyNote}</li>}
    </ul>
  );
}

export function AdultAbgResultPanel({
  result,
}: {
  readonly result: ValidAdultAbgCalculation;
}) {
  return (
    <section
      className="adult-abg-results"
      aria-labelledby="adult-abg-results-title"
      aria-live="polite"
    >
      <h3 id="adult-abg-results-title">Results</h3>
      <p>pH status: <output>{pHStatusLabel(result.pHStatus)}</output></p>
      <p>
        Primary disorder:{" "}
        <output>{primaryDisorderLabel(result.primaryDisorder)}</output>
      </p>

      {result.winterAssessment && (
        <div>
          <p>
            Winter&apos;s expected PaCO2:{" "}
            <output>
              {formatAdultAbgDecimal(result.winterAssessment.expected)} mmHg
            </output>
          </p>
          <p>
            Expected range:{" "}
            <output>
              {formatAdultAbgDecimal(result.winterAssessment.lower)}–
              {formatAdultAbgDecimal(result.winterAssessment.upper)} mmHg
            </output>
          </p>
          <p>
            {result.winterAssessment.interpretation === "below-expected"
              ? "Measured PaCO2 below the expected range: possible additional respiratory alkalosis."
              : result.winterAssessment.interpretation === "above-expected"
                ? "Measured PaCO2 above the expected range: possible additional respiratory acidosis."
                : "Measured PaCO2 within the expected range: appropriate respiratory compensation."}
          </p>
        </div>
      )}

      {result.anionGap && (
        <div>
          <p>
            Anion gap:{" "}
            <output>{formatAdultAbgDecimal(result.anionGap.value)} mEq/L</output>
          </p>
          {result.primaryDisorder !== "metabolic-acidosis" ? (
            <p>{adultAbgMessages.anionGapNotInterpreted}</p>
          ) : null}
          <p>{adultAbgMessages.anionGapLaboratoryNote}</p>
          {result.anionGap.corrected === undefined && (
            <p>{adultAbgMessages.uncorrectedAlbuminNote}</p>
          )}
        </div>
      )}

      {result.anionGap?.corrected !== undefined && (
        <p>
          Albumin-corrected anion gap:{" "}
          <output>
            {formatAdultAbgDecimal(result.anionGap.corrected)} mEq/L
          </output>
        </p>
      )}

      {result.anionGap?.classification && (
        <p>
          {result.anionGap.classification === "low"
            ? categoryLabel(result.anionGap.classification)
            : `${categoryLabel(result.anionGap.classification)} metabolic acidosis.`}
          {result.anionGap.classificationUsesCorrectedValue && (
            <> {adultAbgMessages.correctedClassificationNote}</>
          )}
        </p>
      )}

      {result.possibleMixedDisorder && (
        <p className="input-warning" role="status">
          {adultAbgMessages.mixedDisorderWarning}
        </p>
      )}
      {result.primaryDisorder === "mixed-or-compensated" && (
        <p className="input-warning" role="status">
          {adultAbgMessages.compensatedDisorderWarning}
        </p>
      )}

      <SafetyNotes hasAnionGap={result.anionGap !== undefined} />
    </section>
  );
}

export function AdultAbgCalculatorForm({
  calculator,
}: {
  readonly calculator: CalculatorDefinition;
}) {
  const [values, setValues] = useState<AdultAbgInput>(emptyInput);
  const [calculation, setCalculation] = useState<AdultAbgCalculation>();

  function updateValue(field: AdultAbgField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setCalculation(undefined);
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCalculation(calculateAdultAbg(values));
  }

  function reset() {
    setValues(emptyInput);
    setCalculation(undefined);
  }

  const fieldErrors = calculation?.fieldErrors ?? {};
  const validResult = calculation?.kind === "valid" ? calculation : undefined;

  return (
    <>
      <form className="adult-abg-form" onSubmit={calculate} noValidate>
        {inputFieldOrder.map((id) => {
          const definition = calculator.inputs.find(
            (input) =>
              input.id === definitionInputIds[id] && input.kind === "text",
          );
          if (!definition || definition.kind !== "text") {
            throw new TypeError(
              `Adult ABG definition is missing its ${definitionInputIds[id]} text input.`,
            );
          }
          const { label, required } = definition;
          return (
            <fieldset className="calculator-input" key={id}>
              <legend>{label}</legend>
              <label htmlFor={`adult-abg-${id}`}>
                {label}
                {required ? " (required)" : " (optional)"}
              </label>
              <input
                id={`adult-abg-${id}`}
                name={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={values[id]}
                required={required}
                aria-invalid={fieldErrors[id] ? "true" : undefined}
                aria-describedby={fieldErrors[id] ? `adult-abg-${id}-error` : undefined}
                onChange={(event) => updateValue(id, event.currentTarget.value)}
              />
              {fieldErrors[id] && (
                <p className="input-error" id={`adult-abg-${id}-error`} role="alert">
                  {fieldErrors[id]}
                </p>
              )}
            </fieldset>
          );
        })}
        <button type="submit">Calculate ABG</button>
        <button type="button" onClick={reset}>Reset</button>
      </form>

      {calculation?.kind === "invalid-required-input" && (
        <p className="input-error" role="alert">
          Correct the required values before calculating.
        </p>
      )}

      {validResult && <AdultAbgResultPanel result={validResult} />}

      {!validResult && <SafetyNotes />}
    </>
  );
}
