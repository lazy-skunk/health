import { SelectInput, TextInput } from "../../FormControls";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import type { CatalogFood } from "./catalog";
import {
  localizedNutrientLabels,
  maximumPfcRatio,
  nutrientOptions,
  type ConstraintFormState,
  type FoodFormState,
  type NutrientKey,
} from "./nutrition";

export function CatalogNutrientHeader(props: { label: string; unit: string }) {
  return (
    <th className="p-2 text-right font-semibold">
      {props.label}
      <span className="text-foreground/50 block font-normal">{props.unit}/100g</span>
    </th>
  );
}

export function CatalogNutrientCell(props: { food: CatalogFood; nutrient: NutrientKey }) {
  return (
    <td className="p-2 text-right whitespace-nowrap tabular-nums">
      {props.food.values[props.nutrient]}
    </td>
  );
}

export function FoodEditor(props: {
  canRemove: boolean;
  food: FoodFormState;
  index: number;
  locale: Locale;
  onChange: (food: FoodFormState) => void;
  onRemove: () => void;
}) {
  const update = (key: keyof FoodFormState, value: string) =>
    props.onChange({ ...props.food, [key]: value });
  return (
    <div className="bg-foreground/3 grid gap-4 rounded p-4 motion-safe:transition-opacity motion-safe:starting:opacity-0">
      <EditorHeader {...props} title={`${t(props.locale, "nutrition.food")} ${props.index + 1}`} />
      <div className="grid gap-4">
        <TextInput
          label={t(props.locale, "form.name")}
          value={props.food.name}
          onChange={(value) => update("name", value)}
        />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
          {nutrientOptions.map((nutrient) => (
            <TextInput
              key={nutrient}
              label={`${t(props.locale, `nutrient.${nutrient}`)} (${nutrient === "energy" ? "kcal" : "g"})`}
              min="0"
              type="number"
              value={props.food[nutrient]}
              onChange={(value) => update(nutrient, value)}
            />
          ))}
          <TextInput
            label={t(props.locale, "nutrition.min_g")}
            min="0"
            step="1"
            type="number"
            value={props.food.minimum}
            onChange={(value) => update("minimum", value)}
          />
          <TextInput
            label={t(props.locale, "nutrition.max_g")}
            min="0"
            step="1"
            type="number"
            value={props.food.maximum}
            onChange={(value) => update("maximum", value)}
          />
        </div>
      </div>
    </div>
  );
}

export function ConstraintEditor(props: {
  canRemove: boolean;
  constraint: ConstraintFormState;
  index: number;
  locale: Locale;
  onChange: (constraint: ConstraintFormState) => void;
  onRemove: () => void;
}) {
  return (
    <div className="bg-foreground/3 grid gap-4 rounded p-4 motion-safe:transition-opacity motion-safe:starting:opacity-0">
      <EditorHeader
        {...props}
        title={`${t(props.locale, "nutrition.constraint")} ${props.index + 1}`}
      />
      <div className="grid grid-cols-2 items-end gap-4 lg:grid-cols-4">
        <SelectInput
          label={t(props.locale, "nutrition.nutrient")}
          value={props.constraint.nutrient}
          options={nutrientOptions}
          labels={localizedNutrientLabels(props.locale)}
          onChange={(value) =>
            props.onChange({
              ...props.constraint,
              ...(value === "energy"
                ? { nutrient: value, unit: "energy" as const }
                : { nutrient: value, unit: "amount" as const }),
            })
          }
        />
        <SelectInput
          label={t(props.locale, "nutrition.min_max")}
          value={props.constraint.minMax}
          options={["max", "min"]}
          labels={{ max: t(props.locale, "nutrition.max"), min: t(props.locale, "nutrition.min") }}
          onChange={(value) => props.onChange({ ...props.constraint, minMax: value })}
        />
        <TextInput
          label={t(props.locale, "nutrition.value")}
          max={props.constraint.unit === "pfc_ratio" ? String(maximumPfcRatio) : undefined}
          min="0"
          type="number"
          value={props.constraint.value}
          onChange={(value) => props.onChange({ ...props.constraint, value })}
        />
        <SelectInput
          label={t(props.locale, "nutrition.unit")}
          value={props.constraint.unit}
          labels={{
            amount: "g",
            energy: "kcal",
            pfc_ratio: "%",
          }}
          options={props.constraint.nutrient === "energy" ? ["energy"] : ["amount", "pfc_ratio"]}
          onChange={(unit) => {
            if (props.constraint.nutrient !== "energy" && unit !== "energy") {
              props.onChange({ ...props.constraint, unit });
            }
          }}
        />
      </div>
    </div>
  );
}

function EditorHeader(props: {
  canRemove: boolean;
  locale: Locale;
  onRemove: () => void;
  title: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <strong>{props.title}</strong>
      <button
        className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded bg-red-100 px-4 py-2 text-red-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-red-900 dark:text-red-100"
        disabled={!props.canRemove}
        onClick={props.onRemove}
        type="button"
      >
        {t(props.locale, "form.remove")}
      </button>
    </div>
  );
}
