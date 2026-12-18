import type { CalculatorDefinition } from "../registry/calculatorDefinition";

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
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
