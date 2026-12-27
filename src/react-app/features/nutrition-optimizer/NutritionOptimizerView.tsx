import { useState } from "react";
import type { FormEvent } from "react";

import { SelectInput } from "../../FormControls";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import { FoodCatalogSelector } from "./FoodCatalogSelector";
import {
  initialConstraint,
  initialFood,
  localizedNutrientLabels,
  nutrientOptions,
  parseNutritionForm,
  maxNutritionRows,
  type NutritionDraft,
} from "./nutrition";
import { ConstraintEditor, FoodEditor } from "./NutritionEditors";
import { NutritionResult } from "./NutritionResult";
import { useOptimization } from "./useOptimization";
export function NutritionOptimizerView(props: { locale: Locale }) {
  const [input, setInput] = useState<NutritionDraft>({
    foods: [],
    constraints: [initialConstraint],
    objective: { sense: "maximize", nutrient: "energy" },
  });
  const { isOptimizing, result, start, reset, cancel } = useOptimization();
  const { foods, constraints, objective } = input;
  const parsed = parseNutritionForm(input);
  const validationError = typeof parsed === "string" ? parsed : null;

  function change(patch: Partial<NutritionDraft>) {
    setInput({ ...input, ...patch });
    reset();
  }
  function optimize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typeof parsed !== "string" && !isOptimizing) start(parsed);
  }

  return (
    <div className="grid gap-6">
      <fieldset className="bg-foreground/3 grid min-w-0 gap-4 rounded p-4" disabled={isOptimizing}>
        <h2 className="font-semibold">{t(props.locale, "nutrition.foods")}</h2>
        <FoodCatalogSelector
          locale={props.locale}
          canSelect={foods.length < maxNutritionRows}
          onSelect={(food) => change({ foods: [...foods, food] })}
        />
      </fieldset>
      <form className="grid gap-6" onSubmit={optimize}>
        <fieldset className="grid min-w-0 gap-6" disabled={isOptimizing}>
          <div className="bg-foreground/3 grid gap-4 rounded p-4">
            {foods.map((food, index) => (
              <FoodEditor
                canRemove={true}
                food={food}
                index={index}
                key={index}
                locale={props.locale}
                onChange={(food) => change({ foods: foods.with(index, food) })}
                onRemove={() => change({ foods: foods.toSpliced(index, 1) })}
              />
            ))}
            <button
              className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer justify-self-start rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
              disabled={foods.length >= maxNutritionRows}
              onClick={() => change({ foods: [...foods, { ...initialFood }] })}
              type="button"
            >
              {t(props.locale, "nutrition.add_food")}
            </button>
          </div>
          <div className="bg-foreground/3 grid grid-cols-2 gap-4 rounded p-4">
            <h2 className="col-span-2 font-semibold">{t(props.locale, "nutrition.objective")}</h2>
            <SelectInput
              label={t(props.locale, "nutrition.sense")}
              value={objective.sense}
              options={["maximize", "minimize"]}
              labels={{
                maximize: t(props.locale, "nutrition.maximize"),
                minimize: t(props.locale, "nutrition.minimize"),
              }}
              onChange={(value) =>
                change({
                  objective: {
                    ...objective,
                    sense: value,
                  },
                })
              }
            />
            <SelectInput
              label={t(props.locale, "nutrition.nutrient")}
              value={objective.nutrient}
              options={nutrientOptions}
              labels={localizedNutrientLabels(props.locale)}
              onChange={(value) => change({ objective: { ...objective, nutrient: value } })}
            />
          </div>
          <div className="bg-foreground/3 grid gap-4 rounded p-4">
            <h2 className="font-semibold">{t(props.locale, "nutrition.constraints")}</h2>
            {constraints.map((constraint, index) => (
              <ConstraintEditor
                canRemove={constraints.length > 1}
                constraint={constraint}
                index={index}
                key={index}
                locale={props.locale}
                onChange={(constraint) =>
                  change({ constraints: constraints.with(index, constraint) })
                }
                onRemove={() => change({ constraints: constraints.toSpliced(index, 1) })}
              />
            ))}
            <button
              className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer justify-self-start rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
              disabled={constraints.length >= maxNutritionRows}
              onClick={() => change({ constraints: [...constraints, { ...initialConstraint }] })}
              type="button"
            >
              {t(props.locale, "nutrition.add_constraint")}
            </button>
          </div>
          <button
            className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer justify-self-start rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
            disabled={isOptimizing || !!validationError}
            type="submit"
          >
            {isOptimizing
              ? t(props.locale, "nutrition.optimizing")
              : t(props.locale, "nutrition.optimize")}
          </button>
        </fieldset>
        {isOptimizing && (
          <button
            className="bg-foreground/3 cursor-pointer rounded px-4 py-2 motion-safe:transition motion-safe:active:translate-y-px"
            type="button"
            onClick={cancel}
          >
            {t(props.locale, "nutrition.cancel")}
          </button>
        )}
        <div role="alert" className="empty:absolute">
          {validationError && (
            <p className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
              {t(props.locale, validationError)}
            </p>
          )}
        </div>
      </form>
      <NutritionResult locale={props.locale} result={result} />
    </div>
  );
}
