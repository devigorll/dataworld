/**
 * Shared domain types. Used by both server (connectors, API routes) and client (UI).
 */

export type CategoryId =
  | "economy"
  | "population"
  | "health"
  | "education"
  | "environment"
  | "agriculture"
  | "energy"
  | "trade"
  | "infrastructure"
  | "technology"
  | "social";

/**
 * How a source exposes a dataset. The UI must never present a catalog entry as a data API.
 *  - api:      the platform can query the values directly (preview available)
 *  - catalog:  only metadata + links to the dataset are available
 *  - download: the source offers files for download, no queryable API used here
 */
export type AccessType = "api" | "catalog" | "download";

export type AuthMode = "none" | "key-optional" | "key-required";

export type FileFormat = "JSON" | "CSV" | "XML" | "XLSX" | "JSON-stat" | "SDMX" | "ZIP" | "HTML" | "PDF" | "Outro";

export interface SourceInfo {
  id: SourceId;
  name: string;
  institution: string;
  homepage: string;
  docsUrl: string;
  license: string;
  licenseUrl?: string;
  commercialUse: "sim" | "não" | "verificar";
  auth: AuthMode;
  /** Whether the upstream answers browser CORS requests (measured, see docs/SOURCES.md). */
  cors: boolean;
  accessTypes: AccessType[];
  formats: FileFormat[];
  coverage: string;
  rateLimit: string;
  notes?: string;
  /** False when it needs a key that is not configured on the server. */
  enabled: boolean;
  disabledReason?: string;
}

export type SourceId = "worldbank" | "owid" | "imf" | "who" | "ibge" | "ibge-sidra" | "bcb" | "eurostat" | "oecd" | "datagov-us" | "dadosgov-br" | "faostat";

export interface DatasetLinks {
  /** Human page at the original source. */
  source?: string;
  /** Machine-readable data endpoint (only when real and documented). */
  api?: string;
  /** Direct file download (only when the source exposes one). */
  download?: string;
  docs?: string;
}

/** Reference to a queryable series, interpreted by the owning connector. */
export interface SeriesRef {
  source: SourceId;
  /** Connector-specific code: WB indicator code, OWID slug, IMF indicator, etc. */
  code: string;
  /** Optional extra params serialised as a string (e.g. Eurostat filters). */
  params?: string;
}

export interface DatasetResult {
  /** Stable id: `${source}:${code}` (+params). */
  id: string;
  title: string;
  description?: string;
  category?: CategoryId;
  source: SourceId;
  sourceName: string;
  institution: string;
  /** Indicator / dataset code at the source. */
  code?: string;
  /** ISO3 countries this result refers to (empty = global / multi-country). */
  countries: string[];
  /** e.g. "1960–2024" if known from metadata. */
  period?: string;
  formats: FileFormat[];
  lastUpdated?: string;
  license?: string;
  unit?: string;
  accessType: AccessType;
  links: DatasetLinks;
  /** Present when the data can be previewed inside the app. */
  series?: SeriesRef;
  /** Relevance score (search only). */
  score?: number;
  /** True for entries from the curated, verified catalog. */
  curated?: boolean;
  /** Concept key that links equivalent indicators across sources (for comparison). */
  concept?: string;
}

export interface SeriesPoint {
  /** ISO3 when available, otherwise the source's entity code. */
  entity: string;
  entityName: string;
  /** Year or period label as reported by the source (e.g. "2023", "2024-05"). */
  period: string;
  value: number | null;
}

export interface SeriesResponse {
  ref: SeriesRef;
  title: string;
  unit?: string;
  source: SourceId;
  sourceName: string;
  points: SeriesPoint[];
  /** Upstream URL actually requested (so users can reproduce it). */
  requestUrl: string;
  links: DatasetLinks;
  lastUpdated?: string;
  license?: string;
  notes?: string[];
  frequency?: "annual" | "monthly" | "quarterly" | "daily" | "other";
}

export interface ParsedQuery {
  raw: string;
  /** Free text left after removing recognised entities. */
  text: string;
  countries: string[]; // ISO3
  category?: CategoryId;
  concepts: string[];
  from?: number;
  to?: number;
}

export interface SearchFilters {
  countries?: string[];
  category?: CategoryId;
  sources?: SourceId[];
  access?: AccessType;
  format?: FileFormat;
  from?: number;
  to?: number;
}

export interface SourceSearchStatus {
  source: SourceId;
  ok: boolean;
  count: number;
  ms: number;
  error?: string;
  skipped?: string;
}

export interface SearchResponse {
  query: ParsedQuery;
  results: DatasetResult[];
  statuses: SourceSearchStatus[];
  facets: {
    sources: Record<string, number>;
    categories: Record<string, number>;
    access: Record<string, number>;
    formats: Record<string, number>;
  };
}

export interface CountryProfile {
  iso3: string;
  iso2: string;
  name: string;
  officialName?: string;
  nameEn?: string;
  capital?: string;
  continent?: string;
  region?: string;
  subregion?: string;
  incomeLevel?: string;
  area?: { value: number; unit: string };
  currencies: { code: string; name: string }[];
  languages: string[];
  population?: { value: number; year: string; source: string };
  latlng?: [number, number];
  history?: string;
  sources: { label: string; url: string }[];
  warnings: string[];
}
