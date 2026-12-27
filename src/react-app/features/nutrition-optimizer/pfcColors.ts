import colors from "tailwindcss/colors";

export const pfcNutrients = [
  { nutrient: "protein", color: colors.red[500] },
  { nutrient: "fat", color: colors.yellow[500] },
  { nutrient: "carbohydrates", color: colors.blue[500] },
] as const;
