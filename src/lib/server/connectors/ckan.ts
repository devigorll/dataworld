import "server-only";
import type { DatasetResult, FileFormat, SourceId } from "@/lib/shared/types";
import { getJson } from "../http";
import { guessCategory, truncate } from "./util";

/** Subset of the CKAN Action API package schema we use. */
export interface CkanPackage {
  id: string;
  name: string;
  title: string;
  notes?: string;
  license_title?: string;
  license_url?: string;
  metadata_modified?: string;
  organization?: { title?: string; name?: string };
  groups?: { title?: string; display_name?: string }[];
  tags?: { name: string }[];
  resources: { id: string; name?: string; format?: string; url: string; description?: string }[];
}

export async function ckanSearch(base: string, q: string, rows: number, headers?: Record<string, string>) {
  const url = `${base}/api/3/action/package_search?q=${encodeURIComponent(q)}&rows=${rows}`;
  const res = await getJson<{ success: boolean; result: { count: number; results: CkanPackage[] } }>(url, {
    timeoutMs: 15000,
    ttlMs: 3 * 3600 * 1000,
    headers,
  });
  if (!res.success) throw new Error("CKAN retornou success=false");
  return res.result;
}

export function normaliseFormat(f?: string): FileFormat | undefined {
  const u = (f ?? "").toUpperCase().trim();
  if (!u) return undefined;
  if (u.includes("CSV")) return "CSV";
  if (u.includes("JSON")) return "JSON";
  if (u.includes("XLS")) return "XLSX";
  if (u.includes("XML")) return "XML";
  if (u.includes("ZIP")) return "ZIP";
  if (u.includes("PDF")) return "PDF";
  if (u.includes("HTML") || u.includes("HTM")) return "HTML";
  return "Outro";
}

/** Map a CKAN package to our result model as a *catalog* entry (metadata + links). */
export function ckanToResult(
  pkg: CkanPackage,
  opts: { source: SourceId; sourceName: string; institution: string; site: string; countries: string[]; docs: string },
): DatasetResult {
  const formats = [...new Set(pkg.resources.map((r) => normaliseFormat(r.format)).filter(Boolean))] as FileFormat[];
  const downloadable = pkg.resources.find((r) => ["CSV", "XLSX", "ZIP", "JSON"].includes(normaliseFormat(r.format) ?? ""));
  return {
    id: `${opts.source}:${pkg.name}`,
    title: pkg.title,
    description: truncate(pkg.notes),
    source: opts.source,
    sourceName: opts.sourceName,
    institution: pkg.organization?.title ? `${opts.institution} · ${pkg.organization.title}` : opts.institution,
    code: pkg.name,
    countries: opts.countries,
    formats: formats.length ? formats : ["Outro"],
    lastUpdated: pkg.metadata_modified?.slice(0, 10),
    license: pkg.license_title,
    accessType: "catalog",
    category: guessCategory(pkg.title, pkg.groups?.map((g) => g.title ?? g.display_name).join(" "), pkg.tags?.map((t) => t.name).join(" ")),
    links: {
      source: `${opts.site}/dataset/${pkg.name}`,
      api: `${opts.site}/api/3/action/package_show?id=${pkg.name}`,
      download: downloadable?.url,
      docs: opts.docs,
    },
  };
}
