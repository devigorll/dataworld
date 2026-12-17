const nfCompact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export function fmtNumber(v: number | null | undefined, opts: { compact?: boolean } = {}) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const abs = Math.abs(v);
  if (opts.compact && abs >= 10_000) return nfCompact.format(v);
  if (abs >= 1000) return nf0.format(v);
  return nf2.format(v);
}

export function fmtArea(v?: number) {
  if (v === undefined) return "—";
  return `${nf0.format(v)} km²`;
}

export function fmtDate(iso?: string) {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

export const INCOME_PT: Record<string, string> = {
  "High income": "Renda alta",
  "Upper middle income": "Renda média-alta",
  "Lower middle income": "Renda média-baixa",
  "Low income": "Renda baixa",
  "Not classified": "Não classificado",
};
