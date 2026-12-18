import { describe, expect, it } from "vitest";
import {
  createCalculatorIdStore,
  type KeyValueStorage,
} from "./calculatorIdStore";

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  keys() {
    return [...this.values.keys()];
  }
}

describe("calculator ID storage", () => {
  it("persists only favourite and recent calculator IDs, with recents capped at ten", () => {
    const storage = new MemoryStorage();
    const store = createCalculatorIdStore(storage);

    store.toggleFavourite("calculator-1");
    for (let index = 0; index < 12; index += 1) {
      store.addRecentId(`calculator-${index}`);
    }

    expect(store.getFavourites()).toEqual(["calculator-1"]);
    expect(store.getRecentIds()).toHaveLength(10);
    expect(store.getRecentIds()[0]).toBe("calculator-11");
    expect(storage.keys().sort()).toEqual([
      "rakinaz:favourites",
      "rakinaz:recentCalculatorIds",
    ]);
  });

  it("rejects malformed stored state instead of silently replacing it", () => {
    const storage = new MemoryStorage();
    storage.setItem("rakinaz:favourites", "not-json");

    expect(() => createCalculatorIdStore(storage).getFavourites()).toThrow(
      'Stored calculator IDs in "rakinaz:favourites" are invalid JSON.',
    );
  });

  it("rejects values that are not calculator IDs", () => {
    const store = createCalculatorIdStore(new MemoryStorage());

    expect(() => store.addRecentId("weight_70_kg")).toThrow(
      "Value must be a valid calculator ID.",
    );
  });
});
