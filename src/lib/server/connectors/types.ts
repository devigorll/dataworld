import type { DatasetResult, ParsedQuery, SearchFilters, SeriesRef, SeriesResponse, SourceInfo } from "@/lib/shared/types";

export interface SearchContext {
  query: ParsedQuery;
  filters: SearchFilters;
  /** Countries to scope results to (query countries ∪ filter countries). */
  countries: string[];
  limit: number;
}

/** A full dataset file served by our own API (see /api/download). */
export interface DownloadFile {
  /** Suggested file name, without path. */
  filename: string;
  /** CSV text, or the upstream CSV stream passed through unchanged. */
  body: string | ReadableStream<Uint8Array>;
  /** Upstream URL the data came from (sent as a header for transparency). */
  upstreamUrl: string;
}

export interface SeriesRequest {
  ref: SeriesRef;
  countries: string[]; // ISO3
  from?: number;
  to?: number;
}

/**
 * A connector wraps one institution's API. It owns everything specific to that source:
 * authentication, parameters, metadata mapping, limits and formats.
 * To add a source, implement this interface and register it in ./registry.ts.
 */
export interface Connector {
  info: SourceInfo;
  /** Search the source for datasets matching the context. Must never throw for "no results". */
  search(ctx: SearchContext): Promise<DatasetResult[]>;
  /** Fetch a normalised time series. Only for connectors with accessType "api". */
  series?(req: SeriesRequest): Promise<SeriesResponse>;
  /** Full dataset as CSV (all countries, all periods). Only where verified against the live API. */
  download?(ref: SeriesRef): Promise<DownloadFile>;
  /** Cheap request used by the status monitor. */
  ping?(): Promise<void>;
}
