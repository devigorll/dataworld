import type { SourceId } from "./types";

/**
 * Sources whose full dataset can be downloaded as CSV through our own server
 * (GET /api/download). Keep in sync with the connectors that implement `download`.
 */
export const FULL_CSV_SOURCES: SourceId[] = ["worldbank", "owid", "imf"];

export function downloadPath(source: SourceId, code: string) {
  return `/api/download?source=${encodeURIComponent(source)}&code=${encodeURIComponent(code)}`;
}
