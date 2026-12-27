import { useEffect, useState } from "react";

import type { OptimizationInput, OptimizeResponse } from "./nutrition";
type Calculation =
  | { status: "idle" }
  | { status: "running"; input: OptimizationInput }
  | { status: "finished"; result: OptimizeResponse };

export function useOptimization() {
  const [calculation, setCalculation] = useState<Calculation>({ status: "idle" });
  useEffect(() => {
    if (calculation.status !== "running") return;
    let active = true;
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function finish(result: OptimizeResponse) {
      if (!active) return;
      active = false;
      setCalculation({ status: "finished", result });
    }
    const fail = () => finish({ status: "Error", errorCode: "nutrition.failed" });
    try {
      worker = new Worker(new URL("./optimizer.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<OptimizeResponse>) => finish(event.data);
      worker.onerror = fail;
      worker.onmessageerror = fail;
      timer = setTimeout(() => finish({ status: "Timeout", errorCode: "nutrition.limit" }), 30000);
      worker.postMessage(calculation.input);
    } catch {
      fail();
    }
    return () => {
      active = false;
      worker?.terminate();
      clearTimeout(timer);
    };
  }, [calculation]);

  return {
    isOptimizing: calculation.status === "running",
    result: calculation.status === "finished" ? calculation.result : null,
    start: (input: OptimizationInput) => setCalculation({ status: "running", input }),
    reset: () => setCalculation({ status: "idle" }),
    cancel: () =>
      setCalculation({
        status: "finished",
        result: { status: "Cancelled", errorCode: "nutrition.cancelled" },
      }),
  };
}
