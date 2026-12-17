import "server-only";

/**
 * Small HTTP toolkit for connectors: timeouts, a single retry for transient failures,
 * and an in-memory TTL cache. The cache is per server instance and only holds
 * upstream responses for a short time — it is not a data store.
 */

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly url?: string,
    public readonly kind: "timeout" | "http" | "network" | "parse" = "http",
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

interface CacheEntry {
  expires: number;
  value: unknown;
}

const MAX_ENTRIES = 400;
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  // refresh LRU position
  cache.delete(key);
  cache.set(key, hit);
  return hit.value as T;
}

function cacheSet(key: string, value: unknown, ttlMs: number) {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, expires: Date.now() + ttlMs });
}

export interface FetchOpts {
  timeoutMs?: number;
  ttlMs?: number;
  headers?: Record<string, string>;
  retries?: number;
  /** Key used for caching; defaults to the URL. Use it to avoid caching secrets in keys. */
  cacheKey?: string;
}

const UA = "WorldDataHub/1.0 (+open-data explorer)";

async function rawFetch(url: string, opts: FetchOpts, parse: "json" | "text"): Promise<unknown> {
  const retries = opts.retries ?? 1;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: parse === "json" ? "application/json" : "*/*", ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 15000),
        cache: "no-store",
      });
      if (!res.ok) {
        const retriable = res.status >= 500 || res.status === 429;
        const err = new UpstreamError(`HTTP ${res.status}`, res.status, url, "http");
        if (retriable && attempt < retries) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        throw err;
      }
      const text = await res.text();
      if (parse === "text") return text;
      try {
        return JSON.parse(text);
      } catch {
        throw new UpstreamError("Resposta não é JSON válido", res.status, url, "parse");
      }
    } catch (e) {
      if (e instanceof UpstreamError && e.kind !== "network") {
        if (e.kind === "http" && (e.status ?? 0) < 500 && e.status !== 429) throw e;
        if (e.kind === "parse") throw e;
      }
      const isTimeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      lastErr = isTimeout
        ? new UpstreamError("Tempo limite excedido", undefined, url, "timeout")
        : e instanceof UpstreamError
          ? e
          : new UpstreamError(e instanceof Error ? e.message : "Falha de rede", undefined, url, "network");
      if (attempt < retries) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== undefined) return hit;
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = loader()
    .then((v) => {
      cacheSet(key, v, ttlMs);
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export function getJson<T = unknown>(url: string, opts: FetchOpts = {}): Promise<T> {
  const ttl = opts.ttlMs ?? 60 * 60 * 1000;
  return cached<T>("json:" + (opts.cacheKey ?? url), ttl, () => rawFetch(url, opts, "json") as Promise<T>);
}

export function getText(url: string, opts: FetchOpts = {}): Promise<string> {
  const ttl = opts.ttlMs ?? 60 * 60 * 1000;
  return cached<string>("text:" + (opts.cacheKey ?? url), ttl, () => rawFetch(url, opts, "text") as Promise<string>);
}

/** Memoise an expensive derived value (e.g. a search index) with a TTL. */
export function memo<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  return cached<T>("memo:" + key, ttlMs, loader);
}

export function describeError(e: unknown): string {
  if (e instanceof UpstreamError) {
    if (e.kind === "timeout") return "A fonte demorou demais para responder (timeout).";
    if (e.status === 401 || e.status === 403) return `Acesso negado pela fonte (HTTP ${e.status}).`;
    if (e.status === 404) return "Recurso não encontrado na fonte (HTTP 404).";
    if (e.status === 429) return "Limite de requisições da fonte atingido (HTTP 429). Tente novamente mais tarde.";
    if (e.status && e.status >= 500) return `A fonte está indisponível no momento (HTTP ${e.status}).`;
    if (e.kind === "parse") return "A fonte retornou um formato inesperado.";
    // Other 4xx (400, 406, 422…): the source answered and rejected the query — not a network failure
    if (e.kind === "http" && e.status) return `A fonte recusou a consulta (HTTP ${e.status}).`;
    return "Falha de rede ao consultar a fonte.";
  }
  return e instanceof Error ? e.message : "Erro desconhecido.";
}
