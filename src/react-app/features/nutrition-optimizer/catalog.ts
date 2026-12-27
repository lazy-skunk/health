import type { Locale } from "../../translations";
import { initialFood, nutrientOptions, type NutrientKey, type FoodFormState } from "./nutrition";
export type FoodSortKey = "name" | NutrientKey;
export type SortOrder = "asc" | "desc";

export const foodSortOptions: FoodSortKey[] = ["name", ...nutrientOptions];
const foodPageSize = 50;
export type CatalogFood = {
  id: string;
  names: { ja: string; en: string | null };
  values: Record<NutrientKey, number>;
};
export type FoodCatalog = CatalogFood[];

export function parseFoodCatalog(data: unknown): FoodCatalog {
  if (
    !data ||
    typeof data !== "object" ||
    !("foods" in data) ||
    !Array.isArray(data.foods) ||
    !("nutrientIdentifiers" in data) ||
    !Array.isArray(data.nutrientIdentifiers)
  )
    throw new Error("Invalid food catalog");
  const ids = data.nutrientIdentifiers;
  function column(id: string) {
    const index = ids.indexOf(id);
    if (index < 0 || ids.lastIndexOf(id) !== index)
      throw new Error("Missing or duplicate nutrient column");
    return index;
  }
  const energy = column("ENERC_KCAL"),
    protein = column("PROT-"),
    fat = column("FAT-"),
    carbohydrates = column("CHOCDF-");
  return data.foods.map((food) => {
    if (
      typeof food?.id !== "string" ||
      typeof food.names?.ja !== "string" ||
      (food.names.en !== null && typeof food.names.en !== "string") ||
      !Array.isArray(food.values)
    )
      throw new Error("Invalid food");
    return {
      id: food.id,
      names: { ja: food.names.ja, en: food.names.en },
      values: {
        energy: parseNutritionValue(food.values[energy]),
        protein: parseNutritionValue(food.values[protein]),
        fat: parseNutritionValue(food.values[fat]),
        carbohydrates: parseNutritionValue(food.values[carbohydrates]),
      },
    };
  });
}
export function catalogFoodName(food: CatalogFood, locale: Locale) {
  return food.names[locale];
}
export function catalogFoodToForm(food: CatalogFood, locale: Locale): FoodFormState {
  const form = { ...initialFood, name: catalogFoodName(food, locale) ?? "" };
  for (const key of nutrientOptions) form[key] = String(food.values[key]);
  return form;
}
export function searchFoodCatalog(
  catalog: FoodCatalog | null,
  search: string,
  sortKey: FoodSortKey,
  sortOrder: SortOrder,
  page: number,
  locale: Locale,
) {
  if (!catalog) return { foods: [], page: 1, totalCount: 0, totalPages: 1 };
  const searchTerms = search.normalize("NFKC").trim().toLowerCase().split(/\s+/u).filter(Boolean);
  const filteredFoods = catalog
    .filter(
      (food) =>
        catalogFoodName(food, locale) !== null &&
        searchTerms.every((term) =>
          Object.values(food.names).some((name) =>
            name?.normalize("NFKC").toLowerCase().includes(term),
          ),
        ),
    )
    .sort((left, right) => compareCatalogFoods(left, right, sortKey, sortOrder, locale));
  const totalPages = Math.max(Math.ceil(filteredFoods.length / foodPageSize), 1);
  const normalizedPage = Math.min(Math.max(page, 1), totalPages);
  const start = (normalizedPage - 1) * foodPageSize;
  return {
    foods: filteredFoods.slice(start, start + foodPageSize),
    page: normalizedPage,
    totalCount: filteredFoods.length,
    totalPages,
  };
}

function parseNutritionValue(value: string): number {
  const normalized = value.trim().replace(/^\(/, "").replace(/\)$/, "");
  if (["Tr", "-", "*", ""].includes(normalized)) return 0;
  const number = Number(normalized);
  if (!Number.isFinite(number) || number < 0) throw new Error("Invalid nutrient value");
  return number;
}

function compareCatalogFoods(
  left: CatalogFood,
  right: CatalogFood,
  sortKey: FoodSortKey,
  sortOrder: SortOrder,
  locale: Locale,
) {
  const direction = sortOrder === "asc" ? 1 : -1;
  if (sortKey === "name") {
    return (
      (catalogFoodName(left, locale) ?? "").localeCompare(
        catalogFoodName(right, locale) ?? "",
        locale,
      ) * direction
    );
  }
  const difference = left.values[sortKey] - right.values[sortKey];
  return difference === 0
    ? (catalogFoodName(left, locale) ?? "").localeCompare(
        catalogFoodName(right, locale) ?? "",
        locale,
      )
    : difference * direction;
}
