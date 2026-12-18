import {
  validateCalculatorDefinition,
  type CalculatorDefinition,
} from "./calculatorDefinition";

const definitionModules = import.meta.glob<unknown>("../calculators/*.json", {
  eager: true,
  import: "default",
});

const definitions: CalculatorDefinition[] = [];
const ids = new Set<string>();

for (const [sourceName, definition] of Object.entries(definitionModules)) {
  const validated = validateCalculatorDefinition(definition, sourceName);
  if (ids.has(validated.id)) {
    throw new TypeError(`Duplicate calculator id "${validated.id}".`);
  }
  ids.add(validated.id);
  definitions.push(validated);
}

export const calculatorDefinitions = definitions.toSorted((left, right) =>
  left.name.localeCompare(right.name),
);
