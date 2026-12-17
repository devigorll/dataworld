"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { useApi } from "@/lib/client/api";
import type { SourceInfo } from "@/lib/shared/types";
import { cx, ErrorNote, Skeleton } from "../ui";

export interface StatusResponse {
  checkedAt: string;
  results: { source: string; name: string; ok: boolean; ms: number; error?: string }[];
}

const AUTH: Record<SourceInfo["auth"], string> = {
  none: "Não exige",
  "key-optional": "Chave opcional",
  "key-required": "Exige chave/token",
};

const ACCESS: Record<string, string> = { api: "API de dados", catalog: "Catálogo", download: "Download" };

export function SourcesPanel() {
  const { data, error, loading, reload } = useApi<SourceInfo[]>("/api/sources");
  const status = useApi<StatusResponse>("/api/status");

  return (
    <div className="flex h-full flex-col" data-testid="sources-panel">
      <div className="flex items-end justify-between gap-3 border-b border-line px-5 pb-3 pt-4">
        <div>
          <p className="eyebrow">Fontes integradas</p>
          <h2 className="mt-1 text-[19px] tracking-tight text-fg">Procedência, acesso e limites</h2>
        </div>
        <button onClick={status.reload} className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted hover:text-fg">
          <RefreshCw size={12} className={cx(status.loading && "animate-spin")} /> Verificar status
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {loading && <Skeleton className="m-5 h-40" />}
        {error && (
          <div className="p-5">
            <ErrorNote message={error} onRetry={reload} />
          </div>
        )}
        {data?.map((s) => {
          const st = status.data?.results.find((r) => r.source === s.id);
          return (
            <article key={s.id} className="border-b border-line px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[14px] text-fg">{s.name}</h3>
                  <p className="text-[12px] text-muted">{s.institution}</p>
                </div>
                <span
                  className={cx(
                    "inline-flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider",
                    !s.enabled ? "text-faint" : st ? (st.ok ? "text-ok" : "text-danger") : "text-faint",
                  )}
                  title={st?.error}
                >
                  <span className={cx("h-1.5 w-1.5 rounded-full", !s.enabled ? "bg-faint" : st ? (st.ok ? "bg-ok" : "bg-danger") : "bg-faint pulse")} />
                  {!s.enabled ? "Não ativada" : st ? (st.ok ? `Online · ${st.ms} ms` : "Indisponível") : status.loading ? "Verificando" : "—"}
                </span>
              </div>
              <dl className="mt-2.5 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-[11.5px]">
                <dt className="text-faint">Tipo</dt>
                <dd className="text-muted">{s.accessTypes.map((a) => ACCESS[a]).join(" + ")}</dd>
                <dt className="text-faint">Autenticação</dt>
                <dd className="text-muted">{AUTH[s.auth]}</dd>
                <dt className="text-faint">CORS no navegador</dt>
                <dd className="text-muted">{s.cors ? "Sim (testado)" : "Não — consultado pelo servidor"}</dd>
                <dt className="text-faint">Formatos</dt>
                <dd className="text-muted">{s.formats.join(", ")}</dd>
                <dt className="text-faint">Cobertura</dt>
                <dd className="text-muted">{s.coverage}</dd>
                <dt className="text-faint">Limites</dt>
                <dd className="text-muted">{s.rateLimit}</dd>
                <dt className="text-faint">Licença</dt>
                <dd className="text-muted">
                  {s.licenseUrl ? (
                    <a href={s.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:text-fg hover:underline">
                      {s.license}
                    </a>
                  ) : (
                    s.license
                  )}
                </dd>
                <dt className="text-faint">Uso comercial</dt>
                <dd className="text-muted">
                  {s.commercialUse === "sim" ? "Permitido (com atribuição)" : s.commercialUse === "não" ? "Não permitido" : "Verificar termos da fonte"}
                </dd>
              </dl>
              {s.notes && <p className="mt-2 text-[11.5px] leading-relaxed text-faint">{s.notes}</p>}
              {s.disabledReason && <p className="mt-1 text-[11.5px] text-warn">{s.disabledReason}</p>}
              {st && !st.ok && st.error && <p className="mt-1 text-[11.5px] text-danger">{st.error}</p>}
              <div className="mt-2 flex gap-4 font-mono text-[10.5px] uppercase tracking-wider">
                <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted hover:text-fg">
                  Site <ExternalLink size={11} />
                </a>
                <a href={s.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted hover:text-fg">
                  Documentação <ExternalLink size={11} />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
