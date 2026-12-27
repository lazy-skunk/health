// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { initialConstraint, parseNutritionForm, type OptimizeResponse } from "./nutrition";
import { NutritionOptimizerView } from "./NutritionOptimizerView";

const input = {
  foods: [
    {
      name: "Egg",
      energy: "134",
      protein: "12.5",
      fat: "10.4",
      carbohydrates: "0.3",
      minimum: "50",
      maximum: "150",
    },
  ],
  objective: { sense: "maximize", nutrient: "energy" } as const,
  constraints: [initialConstraint],
};
const solution: OptimizeResponse = {
  status: "Optimal",
  foodIntakeGrams: { Egg: 149 },
  totalNutrientValues: { energy: 199.66, protein: 0, fat: 0, carbohydrates: 0 },
  pfcCompositionRatio: { protein: 0, fat: 0, carbohydrates: 0 },
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("accepts 200 constraints and rejects more", () => {
  const constraints = Array.from({ length: 200 }, () => initialConstraint);
  expect(parseNutritionForm({ ...input, constraints })).toMatchObject({ foods: [{ energy: 134 }] });
  expect(parseNutritionForm({ ...input, constraints: [...constraints, initialConstraint] })).toBe(
    "nutrition.too_many_rows",
  );
});

async function setup() {
  const replies: Array<(data: OptimizeResponse) => void> = [];
  const terminate = vi.fn();
  vi.stubGlobal("fetch", async () =>
    Response.json({
      foods: [{ id: "1", names: { ja: "卵", en: "Egg" }, values: ["134", "12.5", "10.4", "0.3"] }],
      nutrientIdentifiers: ["ENERC_KCAL", "PROT-", "FAT-", "CHOCDF-"],
    }),
  );
  vi.stubGlobal(
    "Worker",
    class {
      onmessage!: (event: { data: OptimizeResponse }) => void;
      terminate = terminate;
      postMessage() {
        const reply = this.onmessage;
        replies.push((data) => reply({ data }));
      }
    },
  );
  const view = render(<NutritionOptimizerView locale="en" />);
  const search = await screen.findByLabelText("Search foods");
  fireEvent.click(screen.getByRole("button", { name: "Select" }));
  const run = () => fireEvent.click(screen.getByRole("button", { name: "Optimize" }));
  return { ...view, run, replies, terminate, search };
}

it("keeps the result during search and sorting until an input changes", async () => {
  const { run, replies, search } = await setup();
  run();
  act(() => replies[0](solution));
  expect(screen.getByText("149.0 g")).toBeTruthy();

  fireEvent.click(search);
  fireEvent.change(search, { target: { value: "milk" } });
  fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "name" } });
  expect(replies).toHaveLength(1);
  expect(screen.queryByText("149.0 g")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Maximum intake (g)"), { target: { value: "120" } });
  expect(screen.queryByText("149.0 g")).toBeNull();
});

it("ignores a late reply from a cancelled calculation after restarting", async () => {
  const { run, replies, terminate } = await setup();
  run();
  fireEvent.click(screen.getByRole("button", { name: "Cancel calculation" }));
  expect(terminate).toHaveBeenCalledOnce();
  run();
  act(() => replies[0]({ status: "Error", errorCode: "nutrition.failed" }));
  expect(screen.queryByText("Optimizing...")).toBeTruthy();
  act(() => replies[1](solution));
  expect(screen.getByText("149.0 g")).toBeTruthy();
});

it("terminates the worker on timeout and on navigation", async () => {
  const { run, terminate, unmount } = await setup();
  vi.useFakeTimers();
  run();
  act(() => {
    vi.advanceTimersByTime(30000);
  });
  expect(screen.getByText(/Time limit reached/)).toBeTruthy();
  expect(terminate).toHaveBeenCalledOnce();
  run();
  unmount();
  expect(terminate).toHaveBeenCalledTimes(2);
});

it("starts with no selected foods after leaving the view", async () => {
  const { unmount } = await setup();
  expect(screen.getByDisplayValue("Egg")).toBeTruthy();
  unmount();
  render(<NutritionOptimizerView locale="en" />);
  await screen.findByLabelText("Search foods");
  expect(screen.queryByDisplayValue("Egg")).toBeNull();
});

it("rejects empty nutrient values, invalid units and out-of-range ratios before solving", () => {
  expect(parseNutritionForm({ ...input, foods: [{ ...input.foods[0], fat: " " }] })).toBe(
    "nutrition.nutrient_range",
  );
  expect(
    // @ts-expect-error Verify runtime validation of an invalid energy unit.
    parseNutritionForm({ ...input, constraints: [{ ...initialConstraint, unit: "pfc_ratio" }] }),
  ).toBe("nutrition.invalid_constraint");
  expect(
    parseNutritionForm({
      ...input,
      constraints: [{ ...initialConstraint, nutrient: "protein", unit: "pfc_ratio", value: "101" }],
    }),
  ).toBe("nutrition.pfc_range");
});
