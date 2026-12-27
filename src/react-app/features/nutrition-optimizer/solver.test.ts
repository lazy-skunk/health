/// <reference types="node" />
import { createRequire } from "node:module";

import loadHighs from "highs";
import type { LegacyHighs, HighsSolution } from "highs";
import { assert, beforeAll, describe, expect, it } from "vite-plus/test";

import { type OptimizationInput } from "./nutrition";
import { interpretSolution, solveNutrition } from "./solver";

const initialFood = {
  name: "boiled_egg",
  energy: 134,
  protein: 12.5,
  fat: 10.4,
  carbohydrates: 0.3,
  minimum: 50,
  maximum: 150,
};

let highs: LegacyHighs;
beforeAll(async () => {
  highs = await loadHighs({
    locateFile: () => createRequire(import.meta.url).resolve("highs/runtime"),
  });
});
const example = (): OptimizationInput => ({
  foods: [{ ...initialFood }],
  constraints: [{ nutrient: "energy", unit: "energy", minMax: "max", value: 200 }],
  objective: { sense: "maximize", nutrient: "energy" },
});
describe("browser solver model with real WebAssembly", () => {
  it("maximizes integer grams under an energy limit", () => {
    // Arrange
    const input = example();

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    assert(result.status === "Optimal");
    expect(result.foodIntakeGrams.boiled_egg).toBe(149);
    expect(result.totalNutrientValues.energy).toBeLessThanOrEqual(200);
  });
  it("minimizes and respects lower bounds", () => {
    // Arrange
    const input = example();
    input.objective.sense = "minimize";

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    assert(result.status === "Optimal");
    expect(result.foodIntakeGrams.boiled_egg).toBe(50);
  });
  it("reports infeasibility", () => {
    // Arrange
    const input = example();
    input.constraints[0].value = 1;

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    expect(result).toEqual({ status: "Infeasible", errorCode: "nutrition.infeasible" });
  });
  it("supports protein amount and PFC ratio limits", () => {
    // Arrange
    const input: OptimizationInput = {
      foods: [
        {
          name: "protein",
          energy: 400,
          protein: 100,
          fat: 0,
          carbohydrates: 0,
          minimum: 0,
          maximum: 100,
        },
        {
          name: "carbs",
          energy: 400,
          protein: 0,
          fat: 0,
          carbohydrates: 100,
          minimum: 0,
          maximum: 100,
        },
      ],
      objective: { sense: "maximize", nutrient: "energy" },
      constraints: [
        { nutrient: "protein", minMax: "min", unit: "amount", value: 10 },
        { nutrient: "protein", minMax: "max", unit: "pfc_ratio", value: 25 },
      ],
    };

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    assert(result.status === "Optimal");
    expect(result.foodIntakeGrams).toEqual({ protein: 33, carbs: 100 });
    expect(result.pfcCompositionRatio.protein).toBeLessThanOrEqual(25);
  });
  it("allows one gram with positive PFC energy below 1e-6 kcal", () => {
    // Arrange
    const input = example();
    input.foods[0] = { ...initialFood, minimum: 0, protein: 0.00001, fat: 0, carbohydrates: 0 };
    input.objective.sense = "minimize";
    input.constraints = [{ nutrient: "protein", minMax: "min", unit: "pfc_ratio", value: 100 }];

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    expect(result).toMatchObject({
      status: "Optimal",
      foodIntakeGrams: { boiled_egg: 1 },
      pfcCompositionRatio: { protein: 100 },
    });
  });
  it("enforces a 99.9% protein cap even with trace amounts of protein", () => {
    // Arrange
    const input = example();
    const trace = {
      ...initialFood,
      name: "trace",
      minimum: 0,
      protein: 0.00001,
      fat: 0,
      carbohydrates: 0,
    };
    input.foods = [trace, { ...trace, name: "carbs", energy: 200, protein: 0, carbohydrates: 1 }];
    input.objective.sense = "minimize";
    input.constraints = [{ nutrient: "protein", minMax: "max", unit: "pfc_ratio", value: 99.9 }];

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    expect(result).toMatchObject({
      status: "Optimal",
      foodIntakeGrams: { trace: 0, carbs: 1 },
      pfcCompositionRatio: { protein: 0, fat: 0, carbohydrates: 100 },
    });
  });
  it("does not accept zero energy as a valid PFC ratio", () => {
    // Arrange
    const input = example();
    input.foods[0] = { ...initialFood, protein: 0, fat: 0, carbohydrates: 0 };
    input.constraints = [{ nutrient: "protein", minMax: "max", unit: "pfc_ratio", value: 50 }];

    // Act
    const result = solveNutrition(input, highs);

    // Assert
    expect(result).toEqual({ status: "Infeasible", errorCode: "nutrition.infeasible" });
  });
  it("never reports time-limited results as optimal", () => {
    // Arrange
    const input = example();
    const solution = { Status: "Time limit reached" } as HighsSolution;

    // Act
    const result = interpretSolution(input, solution);

    // Assert
    expect(result).toEqual({ status: "Timeout", errorCode: "nutrition.limit" });
  });
});
