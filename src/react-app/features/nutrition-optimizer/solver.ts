import type { HighsSolution, LegacyHighs } from "highs";

import type { NutrientKey } from "./nutrition";
import type { OptimizationInput, OptimizeResponse } from "./nutrition";
import { kcalPerGram } from "./pfc";

function pfcEnergy(values: Record<NutrientKey, number>) {
  return (
    values.protein * kcalPerGram.protein +
    values.fat * kcalPerGram.fat +
    values.carbohydrates * kcalPerGram.carbohydrates
  );
}
function buildModel(input: OptimizationInput) {
  const expression = (coefficients: number[]) =>
    coefficients
      .map((value, index) => `${value < 0 ? "-" : "+"} ${Math.abs(value)} x${index}`)
      .join(" ");
  const rows = input.constraints.map((constraint, index) => {
    const coefficients = input.foods.map((food) => {
      const amountPer100g = food[constraint.nutrient];
      if (constraint.unit !== "pfc_ratio") return amountPer100g / 100;
      const macroEnergy = amountPer100g * kcalPerGram[constraint.nutrient];
      return 100 * macroEnergy - pfcEnergy(food) * constraint.value;
    });
    return ` c${index}: ${expression(coefficients)} ${constraint.minMax === "min" ? ">=" : "<="} ${constraint.unit === "pfc_ratio" ? 0 : constraint.value}`;
  });
  if (input.constraints.some((c) => c.unit === "pfc_ratio")) {
    const gramsOfFoodsWithMacros = expression(
      input.foods.map((food) => (pfcEnergy(food) > 0 ? 1 : 0)),
    );
    rows.push(` minimum_pfc_food_grams: ${gramsOfFoodsWithMacros} >= 1`);
  }
  if (!rows.length) rows.push(" fallback_nonnegative: x0 >= 0");
  return [
    input.objective.sense === "maximize" ? "Maximize" : "Minimize",
    ` objective: ${expression(input.foods.map((food) => food[input.objective.nutrient] / 100))}`,
    "Subject To",
    ...rows,
    "Bounds",
    ...input.foods.map((food, index) => ` ${food.minimum} <= x${index} <= ${food.maximum}`),
    "Generals",
    input.foods.map((_, index) => ` x${index}`).join(" "),
    "End",
  ].join("\n");
}

export function interpretSolution(
  input: OptimizationInput,
  solution: HighsSolution,
): OptimizeResponse {
  if (solution.Status === "Infeasible")
    return { status: "Infeasible", errorCode: "nutrition.infeasible" };
  if (/time|limit/i.test(solution.Status))
    return { status: "Timeout", errorCode: "nutrition.limit" };
  if (solution.Status !== "Optimal") return { status: "Error", errorCode: "nutrition.failed" };
  const grams = input.foods.map((food, index) => {
    const value = solution.Columns[`x${index}`]?.Primal;
    const roundedGrams = Math.round(value);
    if (
      !Number.isFinite(value) ||
      Math.abs(value - roundedGrams) > 1e-5 ||
      roundedGrams < food.minimum ||
      roundedGrams > food.maximum
    ) {
      throw new Error("Invalid solver solution.");
    }
    return roundedGrams;
  });
  function total(key: NutrientKey) {
    return input.foods.reduce((sum, food, i) => sum + (food[key] * grams[i]) / 100, 0);
  }
  const totals = {
    energy: total("energy"),
    protein: total("protein"),
    fat: total("fat"),
    carbohydrates: total("carbohydrates"),
  };
  const energy = pfcEnergy(totals);
  function ratio(key: keyof typeof kcalPerGram) {
    return energy > 0 ? ((totals[key] * kcalPerGram[key]) / energy) * 100 : 0;
  }
  const ratios = {
    protein: ratio("protein"),
    fat: ratio("fat"),
    carbohydrates: ratio("carbohydrates"),
  };
  for (const constraint of input.constraints) {
    if (constraint.unit === "pfc_ratio" && energy <= 0) throw new Error("Zero PFC energy.");
    const value =
      constraint.unit === "pfc_ratio" ? ratios[constraint.nutrient] : totals[constraint.nutrient];
    const limit = constraint.value;
    const tolerance = 1e-6 * Math.max(1, Math.abs(limit));
    if (constraint.minMax === "min" ? value < limit - tolerance : value > limit + tolerance) {
      throw new Error("Solver solution violates a constraint.");
    }
  }
  return {
    status: "Optimal",
    foodIntakeGrams: Object.fromEntries(
      input.foods.map((food, index) => [food.name, grams[index]]),
    ),
    totalNutrientValues: totals,
    pfcCompositionRatio: ratios,
  };
}

export function solveNutrition(input: OptimizationInput, highs: LegacyHighs): OptimizeResponse {
  return interpretSolution(
    input,
    highs.solve(buildModel(input), {
      output_flag: false,
      time_limit: 10,
      mip_rel_gap: 0,
      mip_abs_gap: 0,
      mip_feasibility_tolerance: 1e-9,
    }),
  );
}
