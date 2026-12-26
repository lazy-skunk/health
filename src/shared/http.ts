export const requestTimeoutMs = 15000;

export class RequestTimeoutError extends Error {
  constructor() {
    super("Request timed out");
    this.name = "RequestTimeoutError";
  }
}

export async function withRequestTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  externalSignal?: AbortSignal | null,
  timeoutMs = requestTimeoutMs,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort(externalSignal?.reason);
  const timer = setTimeout(() => controller.abort(new RequestTimeoutError()), timeoutMs);
  let onAbort!: () => void;
  const interrupted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  externalSignal?.addEventListener("abort", cancel, { once: true });
  if (externalSignal?.aborted) cancel();
  try {
    if (controller.signal.aborted) return await interrupted;
    return await Promise.race([task(controller.signal), interrupted]);
  } finally {
    clearTimeout(timer);
    controller.signal.removeEventListener("abort", onAbort);
    externalSignal?.removeEventListener("abort", cancel);
  }
}
