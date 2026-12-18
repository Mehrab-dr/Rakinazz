import { useState, useSyncExternalStore } from "react";
import { calculatorDefinitions } from "../registry/calculatorCatalog";
import type { CalculatorDefinition } from "../registry/calculatorDefinition";
import { browserCalculatorIdStore } from "./calculatorIdStore";
import { CalculatorScreen } from "./CalculatorScreen";
import { InformationScreen } from "./InformationScreen";
import { offlineReadinessStore } from "./offlineReadiness";

type Page = "calculators" | "favourites" | "recent" | "information" | "calculator";
type CalculatorFilter =
  | { readonly type: "all" }
  | { readonly type: "category"; readonly category: string };

export function App() {
  const [idStore] = useState(browserCalculatorIdStore);
  const [favourites, setFavourites] = useState(
    () => idStore?.getFavourites() ?? [],
  );
  const [recentIds, setRecentIds] = useState(() => idStore?.getRecentIds() ?? []);
  const [page, setPage] = useState<Page>("calculators");
  const [filter, setFilter] = useState<CalculatorFilter>({ type: "all" });
  const [selectedCalculator, setSelectedCalculator] =
    useState<CalculatorDefinition>();
  const offlineReady = useSyncExternalStore(
    offlineReadinessStore.subscribe,
    offlineReadinessStore.getSnapshot,
    offlineReadinessStore.getServerSnapshot,
  );

  const categories = [...new Set(calculatorDefinitions.map(({ category }) => category))]
    .sort((left, right) => left.localeCompare(right));

  function showAllCalculators() {
    setFilter({ type: "all" });
    setPage("calculators");
  }

  function toggleFavourite(id: string) {
    if (!idStore) {
      return;
    }
    setFavourites(idStore.toggleFavourite(id));
  }

  function openCalculator(calculator: CalculatorDefinition) {
    if (calculator.status !== "enabled") {
      return;
    }
    setSelectedCalculator(calculator);
    setRecentIds(idStore?.addRecentId(calculator.id) ?? recentIds);
    setPage("calculator");
  }

  function returnToList() {
    setPage("calculators");
  }

  const visibleCalculators = calculatorDefinitions.filter((calculator) => {
    if (page === "favourites") {
      return favourites.includes(calculator.id);
    }
    if (page === "recent") {
      return recentIds.includes(calculator.id);
    }
    return filter.type === "all" || calculator.category === filter.category;
  });
  const orderedCalculators =
    page === "recent"
      ? recentIds
          .map((id) => visibleCalculators.find((calculator) => calculator.id === id))
          .filter((calculator): calculator is CalculatorDefinition => calculator !== undefined)
      : visibleCalculators;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="app-header">
        <h1>RakinaZ</h1>
        <p>Clinical calculators</p>
        {offlineReady && <p role="status">Ready for offline use</p>}
      </header>

      <nav className="primary-navigation" aria-label="Main navigation">
        <button
          type="button"
          aria-current={
            page === "calculators" && filter.type === "all" ? "page" : undefined
          }
          onClick={showAllCalculators}
        >
          All calculators
        </button>
        {categories.map((category) => (
          <button
            type="button"
            key={category}
            aria-pressed={
              page === "calculators" &&
              filter.type === "category" &&
              filter.category === category
            }
            onClick={() => {
              setFilter({ type: "category", category });
              setPage("calculators");
            }}
          >
            {category}
          </button>
        ))}
        <button
          type="button"
          aria-current={page === "favourites" ? "page" : undefined}
          onClick={() => setPage("favourites")}
        >
          Favourites
        </button>
        <button
          type="button"
          aria-current={page === "recent" ? "page" : undefined}
          onClick={() => setPage("recent")}
        >
          Recent
        </button>
        <button
          type="button"
          aria-current={page === "information" ? "page" : undefined}
          onClick={() => setPage("information")}
        >
          Information
        </button>
      </nav>

      <main id="main-content" className="app-content" tabIndex={-1}>
        {page === "information" ? (
          <InformationScreen calculators={calculatorDefinitions} />
        ) : page === "calculator" && selectedCalculator ? (
          <CalculatorScreen calculator={selectedCalculator} onBack={returnToList} />
        ) : (
          <section aria-labelledby="calculator-list-title">
            <h2 id="calculator-list-title">
              {page === "favourites"
                ? "Favourites"
                : page === "recent"
                  ? "Recently viewed"
                  : filter.type === "category"
                    ? filter.category
                    : "Calculators"}
            </h2>
            {orderedCalculators.length === 0 ? (
              <p>
                {page === "favourites"
                  ? "No favourite calculators yet."
                  : page === "recent"
                    ? "No recently viewed calculators."
                    : "No calculator definitions are available yet."}
              </p>
            ) : (
              <ul className="calculator-list">
                {orderedCalculators.map((calculator) => (
                  <li key={calculator.id}>
                    <article className="calculator-card">
                      <div>
                        <h3>{calculator.name}</h3>
                        <p>{calculator.category} · Method {calculator.methodVersion}</p>
                        {calculator.status === "disabled" && (
                          <p className="unavailable" role="status">
                            Unavailable: {calculator.disabledReason ?? "No reason provided."}
                          </p>
                        )}
                      </div>
                      <div className="calculator-actions">
                        {calculator.status === "enabled" && (
                          <button
                            type="button"
                            onClick={() => openCalculator(calculator)}
                          >
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          aria-pressed={favourites.includes(calculator.id)}
                          onClick={() => toggleFavourite(calculator.id)}
                        >
                          {favourites.includes(calculator.id)
                            ? "Remove favourite"
                            : "Add favourite"}
                        </button>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
