export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const favouritesKey = "rakinaz:favourites";
const recentIdsKey = "rakinaz:recentCalculatorIds";
const recentLimit = 10;
const calculatorIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function readIds(storage: KeyValueStorage, key: string): string[] {
  const serialized = storage.getItem(key);
  if (serialized === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch (error) {
    throw new SyntaxError(`Stored calculator IDs in "${key}" are invalid JSON.`, {
      cause: error,
    });
  }

  if (!Array.isArray(parsed)) {
    throw new TypeError(`Stored calculator IDs in "${key}" must be an array.`);
  }

  const parsedIds: unknown[] = parsed;
  const ids: string[] = [];
  for (const id of parsedIds) {
    if (typeof id !== "string" || !calculatorIdPattern.test(id)) {
      throw new TypeError(`Stored values in "${key}" must all be calculator IDs.`);
    }
    ids.push(id);
  }
  return ids;
}

function writeIds(storage: KeyValueStorage, key: string, ids: readonly string[]) {
  storage.setItem(key, JSON.stringify(ids));
}

function assertCalculatorId(id: string) {
  if (!calculatorIdPattern.test(id)) {
    throw new TypeError("Value must be a valid calculator ID.");
  }
}

export function createCalculatorIdStore(storage: KeyValueStorage) {
  const getFavourites = () => readIds(storage, favouritesKey);
  const getRecentIds = () => {
    const storedIds = readIds(storage, recentIdsKey);
    const recentIds = storedIds.slice(0, recentLimit);
    if (storedIds.length > recentLimit) {
      writeIds(storage, recentIdsKey, recentIds);
    }
    return recentIds;
  };

  return {
    getFavourites,
    getRecentIds,
    toggleFavourite(id: string): string[] {
      assertCalculatorId(id);
      const current = getFavourites();
      const updated = current.includes(id)
        ? current.filter((currentId) => currentId !== id)
        : [...current, id];
      writeIds(storage, favouritesKey, updated);
      return updated;
    },
    addRecentId(id: string): string[] {
      assertCalculatorId(id);
      const updated = [
        id,
        ...getRecentIds().filter((currentId) => currentId !== id),
      ].slice(0, recentLimit);
      writeIds(storage, recentIdsKey, updated);
      return updated;
    },
  };
}

export function browserCalculatorIdStore() {
  if (typeof window === "undefined") {
    return undefined;
  }
  return createCalculatorIdStore(window.localStorage);
}
