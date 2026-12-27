import { useEffect, useMemo, useState } from "react";

import { withRequestTimeout } from "../../../shared/http";
import { SelectInput, TextInput } from "../../FormControls";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import {
  catalogFoodName,
  catalogFoodToForm,
  foodSortOptions,
  searchFoodCatalog,
  type FoodCatalog,
  type FoodSortKey,
  type SortOrder,
  parseFoodCatalog,
} from "./catalog";
import { localizedNutrientLabels, type FoodFormState } from "./nutrition";
import { CatalogNutrientCell, CatalogNutrientHeader } from "./NutritionEditors";

export function FoodCatalogSelector(props: {
  locale: Locale;
  onSelect: (food: FoodFormState) => void;
  canSelect: boolean;
}) {
  const [catalog, setCatalog] = useState<FoodCatalog | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const [sortKey, setSortKey] = useState<FoodSortKey>("protein");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  useEffect(() => {
    const controller = new AbortController();
    void withRequestTimeout(async (signal) => {
      const response = await fetch(`${import.meta.env.BASE_URL}food_master.min.json`, {
        signal,
      });
      if (!response.ok) {
        throw new Error("Failed to load food catalog.");
      }
      const data = await response.json();
      return parseFoodCatalog(data);
    }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCatalog(data);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
      });
    return () => controller.abort();
  }, [retry]);

  const result = useMemo(
    () => searchFoodCatalog(catalog, debouncedSearch, sortKey, sortOrder, page, props.locale),
    [catalog, page, props.locale, debouncedSearch, sortKey, sortOrder],
  );

  if (!catalog)
    return (
      <div
        className="bg-foreground/3 grid min-h-40 place-content-center gap-4 rounded p-4 text-center"
        aria-busy={!loadFailed}
      >
        {!loadFailed && (
          <p role="status" className="text-foreground/50 flex items-center gap-2">
            <span className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
            {t(props.locale, "nutrition.database_loading")}
          </p>
        )}
        <div role="alert" className="empty:absolute">
          {loadFailed && (
            <p className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
              {t(props.locale, "nutrition.database_failed")}
            </p>
          )}
        </div>
        {loadFailed && (
          <button
            type="button"
            className="bg-foreground/3 cursor-pointer justify-self-center rounded px-4 py-2 motion-safe:transition motion-safe:active:translate-y-px"
            onClick={() => {
              setLoadFailed(false);
              setRetry((current) => current + 1);
            }}
          >
            {t(props.locale, "nutrition.database_retry")}
          </button>
        )}
      </div>
    );

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          label={t(props.locale, "nutrition.food_catalog")}
          required={false}
          value={search}
          onChange={setSearch}
        />
        <div className="grid grid-cols-2 gap-4">
          <SelectInput
            label={t(props.locale, "nutrition.sort_by")}
            value={sortKey}
            options={foodSortOptions}
            labels={{
              name: t(props.locale, "form.name"),
              ...localizedNutrientLabels(props.locale),
            }}
            onChange={(value) => {
              setSortKey(value);
              setPage(1);
            }}
          />
          <SelectInput
            label={t(props.locale, "nutrition.order")}
            value={sortOrder}
            options={["desc", "asc"]}
            labels={{
              desc: t(props.locale, "nutrition.descending"),
              asc: t(props.locale, "nutrition.ascending"),
            }}
            onChange={(value) => {
              setSortOrder(value);
              setPage(1);
            }}
          />
        </div>
      </div>
      <div className="max-h-80 overflow-auto rounded">
        <table className="bg-foreground/3 w-full min-w-3xl border-collapse">
          <thead className="bg-background sticky top-0 z-10">
            <tr className="bg-foreground/3">
              <th className="p-2 text-left font-semibold">{t(props.locale, "form.name")}</th>
              <CatalogNutrientHeader label={t(props.locale, "nutrient.energy")} unit="kcal" />
              <CatalogNutrientHeader label={t(props.locale, "nutrient.protein")} unit="g" />
              <CatalogNutrientHeader label={t(props.locale, "nutrient.fat")} unit="g" />
              <CatalogNutrientHeader label={t(props.locale, "nutrient.carbohydrates")} unit="g" />
              <th className="p-2 text-left font-semibold">{t(props.locale, "nutrition.select")}</th>
            </tr>
          </thead>
          <tbody>
            {result.foods.map((food) => (
              <tr
                className="even:bg-foreground/3 hover:bg-foreground/6 motion-safe:transition-colors"
                key={food.id}
              >
                <td className="p-2">{catalogFoodName(food, props.locale)}</td>
                <CatalogNutrientCell food={food} nutrient="energy" />
                <CatalogNutrientCell food={food} nutrient="protein" />
                <CatalogNutrientCell food={food} nutrient="fat" />
                <CatalogNutrientCell food={food} nutrient="carbohydrates" />
                <td className="p-2">
                  <button
                    className="disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
                    disabled={!props.canSelect}
                    onClick={() => props.onSelect(catalogFoodToForm(food, props.locale))}
                    type="button"
                  >
                    {t(props.locale, "nutrition.select")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-foreground/50">
          {result.totalCount} {t(props.locale, "nutrition.food_count")} /{" "}
          {t(props.locale, "nutrition.page")} {result.page} / {result.totalPages}
        </span>
        <div className="flex gap-2">
          <button
            className="bg-foreground/3 disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
            disabled={result.page <= 1}
            onClick={() => setPage((current) => current - 1)}
            type="button"
          >
            {t(props.locale, "pagination.previous")}
          </button>
          <button
            className="bg-foreground/3 disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
            disabled={result.page >= result.totalPages}
            onClick={() => setPage((current) => current + 1)}
            type="button"
          >
            {t(props.locale, "pagination.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
