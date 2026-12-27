import { t } from "../../translations";
import type { Locale } from "../../translations";

export type NutrientKey = "energy" | "protein" | "fat" | "carbohydrates";
export type FoodFormState = {
  name: string;
  energy: string;
  protein: string;
  fat: string;
  carbohydrates: string;
  minimum: string;
  maximum: string;
};

export type ConstraintFormState = {
  minMax: "min" | "max";
  nutrient: NutrientKey;
  unit: "amount" | "energy" | "pfc_ratio";
  value: string;
};
export type NutritionDraft = {
  foods: FoodFormState[];
  constraints: ConstraintFormState[];
  objective: { sense: "maximize" | "minimize"; nutrient: NutrientKey };
};

export type OptimizeResponse =
  | {
      status: "Optimal";
      foodIntakeGrams: Record<string, number>;
      totalNutrientValues: Record<NutrientKey, number>;
      pfcCompositionRatio: Record<Macro, number>;
    }
  | { status: "Infeasible"; errorCode: "nutrition.infeasible" }
  | { status: "Timeout"; errorCode: "nutrition.limit" }
  | { status: "Cancelled"; errorCode: "nutrition.cancelled" }
  | { status: "Error"; errorCode: "nutrition.failed" };

export const maxNutritionRows = 200;

export const maximumPfcRatio = 100;
export const nutrientOptions: NutrientKey[] = ["energy", "protein", "fat", "carbohydrates"];
export const initialFood: FoodFormState = {
  name: "",
  energy: "",
  protein: "",
  fat: "",
  carbohydrates: "",
  minimum: "0",
  maximum: "300",
};
export const initialConstraint: ConstraintFormState = {
  minMax: "max",
  nutrient: "energy",
  unit: "energy",
  value: "200",
};

export function localizedNutrientLabels(locale: Locale): Record<NutrientKey, string> {
  return {
    energy: t(locale, "nutrient.energy"),
    protein: t(locale, "nutrient.protein"),
    fat: t(locale, "nutrient.fat"),
    carbohydrates: t(locale, "nutrient.carbohydrates"),
  };
}

export type Macro = Exclude<NutrientKey, "energy">;
type Constraint = { minMax: "min" | "max"; value: number } & (
  | { nutrient: "energy"; unit: "energy" }
  | { nutrient: Macro; unit: "amount" | "pfc_ratio" }
);
export type OptimizationInput = {
  foods: (Record<NutrientKey, number> & { name: string; minimum: number; maximum: number })[];
  constraints: Constraint[];
  objective: NutritionDraft["objective"];
};

function parseNumber(text: string) {
  return text.trim() ? Number(text) : NaN;
}

export function parseNutritionForm(draft: NutritionDraft) {
  if (!draft.foods.length) return "nutrition.add_food_prompt";
  if (draft.foods.length > maxNutritionRows || draft.constraints.length > maxNutritionRows)
    return "nutrition.too_many_rows";
  const names = new Set<string>();
  const foods: OptimizationInput["foods"] = [];
  for (const food of draft.foods) {
    const name = food.name.trim();
    if (!name) return "nutrition.name_required";
    if (names.has(name)) return "nutrition.duplicate_name";
    names.add(name);
    const minimum = parseNumber(food.minimum),
      maximum = parseNumber(food.maximum);
    if (!(minimum >= 0 && maximum <= 1000000)) return "nutrition.intake_bounds";
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum)) return "nutrition.intake_integer";
    if (minimum > maximum) return "nutrition.intake_order";
    const values = {
      energy: parseNumber(food.energy),
      protein: parseNumber(food.protein),
      fat: parseNumber(food.fat),
      carbohydrates: parseNumber(food.carbohydrates),
    };
    if (Object.values(values).some((value) => !(value >= 0 && value <= 1000000)))
      return "nutrition.nutrient_range";
    foods.push({ name, minimum, maximum, ...values });
  }
  const constraints: Constraint[] = [];
  for (const row of draft.constraints) {
    const { nutrient, unit, minMax } = row;
    const value = parseNumber(row.value);
    if (!(value >= 0 && value <= 1000000)) return "nutrition.constraint_range";
    if (nutrient === "energy") {
      if (unit !== "energy") return "nutrition.invalid_constraint";
      constraints.push({ nutrient, unit, minMax, value });
    } else {
      if (unit === "energy") return "nutrition.invalid_constraint";
      if (unit === "pfc_ratio" && value > maximumPfcRatio) return "nutrition.pfc_range";
      constraints.push({ nutrient, unit, minMax, value });
    }
  }
  return { foods, constraints, objective: draft.objective } satisfies OptimizationInput;
}
