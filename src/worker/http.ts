export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export class OperationError extends Error {
  readonly operation: string;

  constructor(operation: string, cause: unknown) {
    super("Worker operation failed", { cause });
    this.name = "OperationError";
    this.operation = operation;
  }
}

export async function perform<T>(operation: string, task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (cause) {
    throw new OperationError(operation, cause);
  }
}
