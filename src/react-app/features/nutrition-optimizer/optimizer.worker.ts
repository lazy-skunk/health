import loadHighs from "highs";
import wasmUrl from "highs/runtime?url";

import type { OptimizationInput, OptimizeResponse } from "./nutrition";
import { solveNutrition } from "./solver";

self.onmessage = async (event: MessageEvent<OptimizationInput>) => {
  try {
    const highs = await loadHighs({ locateFile: () => wasmUrl });
    self.postMessage(solveNutrition(event.data, highs));
  } catch {
    self.postMessage({ status: "Error", errorCode: "nutrition.failed" } satisfies OptimizeResponse);
  }
};
