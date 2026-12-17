"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { downloadPath, FULL_CSV_SOURCES } from "@/lib/shared/download";
import type { SourceId } from "@/lib/shared/types";
import { Button } from "../ui";

/**
 * Downloads the full dataset (all countries, all periods) as CSV through our own
 * server, so the user doesn't need to open the source site. Renders nothing for
 * sources without a verified CSV download.
 */
export function DownloadCsvButton({ source, code, label = "Baixar CSV completo" }: { source: SourceId; code: string; label?: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  if (!FULL_CSV_SOURCES.includes(source)) return null;

  async function run() {
    setState({ busy: true });
    try {
      const res = await fetch(downloadPath(source, code));
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Erro ${res.status}`);
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `${source}_${code}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      setState({ busy: false });
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : "Falha no download." });
    }
  }

  return (
    <span className="inline-flex flex-col">
      <Button size="sm" variant="ghost" onClick={run} disabled={state.busy} title="Todos os países e anos, direto da API oficial da fonte">
        {state.busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
        {state.busy ? "Baixando…" : label}
      </Button>
      {state.error && <span className="ml-2.5 max-w-[260px] text-[11px] text-warn">{state.error}</span>}
    </span>
  );
}
