import type { CalculatorDefinition } from "../registry/calculatorDefinition";
import clinicalSources from "../../register/clinical-sources.json" with { type: "json" };

interface InformationScreenProps {
  readonly calculators: readonly CalculatorDefinition[];
}

export function InformationScreen({ calculators }: InformationScreenProps) {
  return (
    <section aria-labelledby="information-title">
      <h2 id="information-title">Information</h2>
      {calculators.length === 0 ? (
        <p>No calculator methods or sources are registered yet.</p>
      ) : (
        <div className="information-list">
          {calculators.map((calculator) => (
            <article key={calculator.id}>
              <h3>{calculator.name}</h3>
              <p>Method version: {calculator.methodVersion}</p>
              {calculator.sources.length > 0 ? (
                <ul>
                  {calculator.sources.map((source) => (
                    <li key={`${source.title}:${source.url}`}>
                      <span>{source.title}</span>
                      {" — "}
                      <span>{source.url}</span>
                      {" — "}
                      <span>{source.verified ? "Source verified" : "Source not verified"}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No sources have been registered.</p>
              )}
              {calculator.id === "adult-bmi" &&
                clinicalSources
                  .filter((source) => source.id === "who-adult-bmi")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Citation: {source.citation}</p>
                      <p>Supporting: {source.supporting}</p>
                      <p>Retrieved: {source.retrievedAt}</p>
                      <p>Verification: {source.verificationStatus}</p>
                      <p>
                        The WHO 2004 Expert Consultation retained these cut-offs as
                        the international classification and described additional
                        public-health action points (23.0, 27.5, 32.5, 37.5) for
                        Asian populations.
                      </p>
                    </div>
                  ))}
              {calculator.id === "ckd-epi-2021-egfrcr" &&
                clinicalSources
                  .filter((source) => source.id === "ckd-epi-2021")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Citation: {source.citation}</p>
                      <p>Supporting: {source.supporting}</p>
                      <p>Retrieved: {source.retrievedAt}</p>
                      <p>Verification: {source.verificationStatus}</p>
                    </div>
                  ))}
              {calculator.id === "estimated-average-glucose" &&
                clinicalSources
                  .filter((source) => source.id === "adag-eag")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Citation: {source.citation}</p>
                      <p>Supporting: {source.supporting}</p>
                      <p>Retrieved: {source.retrievedAt}</p>
                      <p>Verification: {source.verificationStatus}</p>
                      <p>
                        The formula comes from the ADAG study and describes the
                        relationship between HbA1c and average glucose.
                      </p>
                    </div>
                  ))}
              {calculator.id === "adult-gcs" &&
                clinicalSources
                  .filter((source) => source.id === "adult-gcs-1974")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Calculator ID: {source.calculatorId}</p>
                      <p>Citation: {source.citation}</p>
                      {source.url && <p>Source: {source.url}</p>}
                      <p>Reviewer: {source.reviewerName ?? "Not assigned"}</p>
                      <p>Review date: {source.reviewerDate ?? "Not reviewed"}</p>
                      <p>Review status: {source.reviewStatus}</p>
                      <p>Verification: {source.verificationStatus}</p>
                    </div>
                  ))}
              {calculator.id === "adult-abg" &&
                clinicalSources
                  .filter((source) => source.id === "adult-abg-review")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Review record: {source.calculatorName}</p>
                      <p>Calculator version: {source.calculatorVersion}</p>
                      <p>
                        Reviewer: {source.reviewerName ?? "Pending named reviewer"}
                      </p>
                      <p>Review date: {source.reviewDate}</p>
                      <p>Review status: {source.reviewStatus}</p>
                      <p>
                        Clinical scope:{" "}
                        {Array.isArray(source.clinicalScope)
                          ? source.clinicalScope.join(" ")
                          : source.clinicalScope}
                      </p>
                      <p>Inputs: {source.inputs?.join("; ")}</p>
                      <p>Reference ranges: {source.referenceRanges?.join("; ")}</p>
                      <p>Formulas: {source.formulas?.join(" ")}</p>
                      <p>Anion-gap reference range: {source.anionGapReferenceRange}</p>
                      <ul>
                        {source.sources?.map((reviewSource) => (
                          <li key={reviewSource.topic}>
                            {reviewSource.topic}: {reviewSource.details}
                          </li>
                        ))}
                      </ul>
                      <p>Safety requirements: {source.safetyRequirements?.join(" ")}</p>
                      <p>{source.laboratoryRangeNote}</p>
                      <p>{source.verificationStatus}</p>
                    </div>
                  ))}
              {calculator.id === "serum-osmolality" &&
                clinicalSources
                  .filter((source) => source.id === "serum-osmolality-review")
                  .map((source) => (
                    <div key={source.id}>
                      <p>Review record: {source.calculatorName}</p>
                      <p>Calculator version: {source.calculatorVersion}</p>
                      <p>Reviewer: {source.reviewerName || "Pending named reviewer"}</p>
                      <p>Review date: {source.reviewDate || "Not reviewed"}</p>
                      <p>Review status: {source.reviewStatus}</p>
                      <p>
                        Clinical scope:{" "}
                        {source.clinicalScope?.toString()}
                      </p>
                      <p>Formula: {source.formula}</p>
                      <p>Units: {source.units}</p>
                      <p>Usual reference range: {source.usualReferenceRange}</p>
                      <p>Osmolal gap: {source.osmolalGap}</p>
                      <ul>
                        {source.sources?.map((reviewSource) => (
                          <li key={reviewSource.topic}>
                            {reviewSource.topic}: {reviewSource.details}
                          </li>
                        ))}
                      </ul>
                      <p>{source.laboratoryRangeNote}</p>
                    </div>
                  ))}
              {calculator.id === "estimated-due-date" &&
                clinicalSources
                  .filter((source) =>
                    [
                      "edd-calculation-methods",
                      "acog-term-579",
                      "nice-ng201-edd",
                    ].includes(source.id),
                  )
                  .map((source) => (
                    <div key={source.id}>
                      <p>Citation: {source.citation}</p>
                      {source.url && <p>Source: {source.url}</p>}
                      {source.supporting && <p>Supporting: {source.supporting}</p>}
                      {source.retrievedAt && <p>Retrieved: {source.retrievedAt}</p>}
                      <p>Verification: {source.verificationStatus}</p>
                    </div>
                  ))}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
