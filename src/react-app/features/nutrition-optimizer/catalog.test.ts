/// <reference types="node" />
import { readFileSync } from "node:fs";

import { it, expect } from "vite-plus/test";

import { parseFoodCatalog, catalogFoodToForm, searchFoodCatalog } from "./catalog";

it("reads every food in the shipped catalog", () => {
  const data = JSON.parse(readFileSync("public/food_master.min.json", "utf8"));
  const foods = parseFoodCatalog(data);
  expect(foods.length).toBeGreaterThan(0);
  expect(foods).toHaveLength(data.foods.length);
});
it("uses the same nutrient values for sorting and editing regardless of column order", () => {
  const catalog = parseFoodCatalog({
    nutrientIdentifiers: ["PROT-", "CHOCDF-", "FAT-", "ENERC_KCAL"],
    foods: [
      { id: "1", names: { ja: "甲", en: null }, values: ["2", "0", "0", "8"] },
      { id: "2", names: { ja: "乙", en: "B" }, values: ["(10.2)", "(Tr)", "-", "41"] },
    ],
  });
  const first = searchFoodCatalog(catalog, "", "protein", "desc", 1, "ja").foods[0];
  expect(catalogFoodToForm(first, "ja")).toMatchObject({
    name: "乙",
    protein: "10.2",
    carbohydrates: "0",
    fat: "0",
    energy: "41",
  });
});
it("rejects a missing nutrient column instead of inventing zeroes", () => {
  expect(() =>
    parseFoodCatalog({ nutrientIdentifiers: ["ENERC_KCAL", "PROT-", "FAT-"], foods: [] }),
  ).toThrow();
});
