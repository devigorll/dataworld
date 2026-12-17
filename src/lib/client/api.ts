"use client";

import { useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError("Resposta inválida do servidor.", res.status);
  }
  if (!res.ok) throw new ApiError((body as { error?: string })?.error ?? `Erro ${res.status}`, res.status);
  return body as T;
}

export interface ApiState<T> {
  data?: T;
  error?: string;
  loading: boolean;
  reload: () => void;
}

/** Fetch a JSON endpoint whenever `path` changes. `null` path = idle. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean; key?: string | null }>({ loading: !!path });
  const [nonce, setNonce] = useState(0);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!path) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the request is cleared
      setState({ loading: false });
      return;
    }
    const ctrl = new AbortController();
    const keep = last.current === path;
    last.current = path;
    setState((s) => ({ data: keep ? s.data : undefined, loading: true, key: path }));
    api<T>(path, ctrl.signal)
      .then((data) => setState({ data, loading: false, key: path }))
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setState({ error: e instanceof Error ? e.message : "Erro desconhecido", loading: false, key: path });
      });
    return () => ctrl.abort();
  }, [path, nonce]);

  return { data: state.data, error: state.error, loading: state.loading, reload: () => setNonce((n) => n + 1) };
}

export function qs(params: Record<string, string | number | undefined | null | string[]>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(","));
    } else sp.set(k, String(v));
  }
  return sp.toString();
}
