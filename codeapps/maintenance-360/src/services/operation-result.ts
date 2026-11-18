import type { IOperationResult } from "@microsoft/power-apps/data"

/** Turns a failed `IOperationResult` into a thrown Error so TanStack Query sees real errors. */
export function unwrap<T>(result: IOperationResult<T>): T {
  if (!result.success || result.error) {
    throw new Error(result.error?.message ?? "Data operation failed")
  }
  return result.data as T
}
