import { useState, type FormEvent } from "react";
import {
  calculateSerumOsmolality,
  formatSerumOsmolalityDecimal,
  type SerumOsmolalityCalculation,
  type SerumOsmolalityField,
  type SerumOsmolalityInput,
} from "../engine/serumOsmolality";
import { serumOsmolalityMessages } from "../engine/serumOsmolalityMessages";

const emptyInput: SerumOsmolalityInput = {
  sodium: "",
  glucose: "",
  bun: "",
  measuredOsmolality: "",
};

const inputFields: readonly {
  readonly id: SerumOsmolalityField;
  readonly label: string;
  readonly required: boolean;
}[] = [
  { id: "sodium", label: "Sodium (mmol/L)", required: true },
  { id: "glucose", label: "Glucose (mg/dL)", required: true },
  { id: "bun", label: "BUN (mg/dL)", required: true },
  {
    id: "measuredOsmolality",
    label: "Measured osmolality (mOsm/kg)",
    required: false,
  },
];

type ValidSerumOsmolalityCalculation = Extract<
  SerumOsmolalityCalculation,
  { kind: "valid" }
>;

export function SerumOsmolalityInlineError({
  fieldId,
  error,
}: {
  readonly fieldId?: string;
  readonly error?: string;
}) {
  if (!error) {
    return null;
  }
  return (
    <p
      className="input-error"
      id={fieldId}
      role="alert"
    >
      {error}
    </p>
  );
}

function rangeStatusLabel(
  status: ValidSerumOsmolalityCalculation["rangeStatus"],
): string {
  switch (status) {
    case "below":
      return "Below the usual reference range";
    case "within":
      return "Within the usual reference range";
    case "above":
      return "Above the usual reference range";
  }
}

export function SerumOsmolalityResultPanel({
  result,
}: {
  readonly result: ValidSerumOsmolalityCalculation;
}) {
  return (
    <section
      className="serum-osmolality-results"
      aria-labelledby="serum-osmolality-results-title"
      aria-live="polite"
    >
      <h3 id="serum-osmolality-results-title">Results</h3>
      <p>
        Calculated osmolality:{" "}
        <output>
          {formatSerumOsmolalityDecimal(result.calculatedOsmolality)} mOsm/kg
        </output>
      </p>
      <p>
        Usual reference range: <output>275–295 mOsm/kg</output>
      </p>
      <p>{serumOsmolalityMessages.referenceRangeNote}</p>
      <p>{rangeStatusLabel(result.rangeStatus)}</p>
      {result.osmolalGap !== undefined && (
        <p>
          Osmolal gap:{" "}
          <output>
            {formatSerumOsmolalityDecimal(result.osmolalGap)} mOsm/kg
          </output>
        </p>
      )}
      <ul className="safety-warnings" aria-label="Safety notes">
        {serumOsmolalityMessages.safetyNotes.map((note) => (
          <li key={note}>{note}</li>
        ))}
        {result.osmolalGap !== undefined && (
          <li>{serumOsmolalityMessages.osmolalGapSafetyNote}</li>
        )}
      </ul>
    </section>
  );
}

export function SerumOsmolalityCalculatorForm() {
  const [values, setValues] = useState<SerumOsmolalityInput>(emptyInput);
  const [calculation, setCalculation] = useState<SerumOsmolalityCalculation>();

  function updateValue(field: SerumOsmolalityField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setCalculation(undefined);
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCalculation(calculateSerumOsmolality(values));
  }

  function reset() {
    setValues(emptyInput);
    setCalculation(undefined);
  }

  const fieldErrors = calculation?.fieldErrors ?? {};
  const validResult = calculation?.kind === "valid" ? calculation : undefined;

  return (
    <>
      <form className="serum-osmolality-form" onSubmit={calculate} noValidate>
        {inputFields.map(({ id, label, required }) => (
          <fieldset className="calculator-input" key={id}>
            <legend>{label}</legend>
            <label htmlFor={`serum-osmolality-${id}`}>
              {label}
              {required ? " (required)" : " (optional)"}
            </label>
            <input
              id={`serum-osmolality-${id}`}
              name={id}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={values[id]}
              required={required}
              aria-invalid={fieldErrors[id] ? "true" : undefined}
              aria-describedby={
                fieldErrors[id] ? `serum-osmolality-${id}-error` : undefined
              }
              onChange={(event) => updateValue(id, event.currentTarget.value)}
            />
            <SerumOsmolalityInlineError
              fieldId={`serum-osmolality-${id}-error`}
              error={fieldErrors[id]}
            />
          </fieldset>
        ))}
        <button type="submit">Calculate serum osmolality</button>
        <button type="button" onClick={reset}>
          Reset
        </button>
      </form>

      {calculation?.kind === "invalid-required-input" && (
        <p className="input-error" role="alert">
          Correct the required values before calculating.
        </p>
      )}
      {validResult && <SerumOsmolalityResultPanel result={validResult} />}
    </>
  );
}
