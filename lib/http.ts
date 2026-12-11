import type { Source } from "./shared.ts";
export type Observation<T> = { value: T | null; source: Source };
type Lane = "cg" | "jup" | "rpc";
type State = {
  cache: Map<string, { expires: number; data: Observation<unknown> }>;
  pending: Map<string, Promise<Observation<unknown>>>;
  queue: Map<Lane, Promise<void>>;
  next: Map<Lane, number>;
};
const globalState = globalThis as typeof globalThis & {
  roundTripNetwork?: State;
};
const state = (globalState.roundTripNetwork ??= {
  cache: new Map(),
  pending: new Map(),
  queue: new Map(),
  next: new Map(),
});
const sleep = (n: number) => new Promise<void>((r) => setTimeout(r, n));
async function acquire(lane: Lane) {
  const slot = (state.queue.get(lane) ?? Promise.resolve()).then(async () => {
    let delay: number;
    while ((delay = (state.next.get(lane) ?? 0) - Date.now()) > 0)
      await sleep(delay);
    state.next.set(
      lane,
      Date.now() +
        {
          cg: process.env.COINGECKO_PLAN === "demo" ? 2200 : 610,
          jup: 1100,
          rpc: 150,
        }[lane],
    );
  });
  state.queue.set(lane, slot);
  await slot;
}
export async function observe<T>(
  lane: Lane,
  url: string,
  endpoint: string,
  init: RequestInit = {},
  key = endpoint,
  ttl = 55000,
): Promise<Observation<T>> {
  const hit = state.cache.get(key);
  if (ttl && hit && hit.expires > Date.now()) {
    state.cache.delete(key);
    state.cache.set(key, hit);
    return hit.data as Observation<T>;
  }
  const pending = state.pending.get(key);
  if (ttl && pending) return pending as Promise<Observation<T>>;
  const request = async (): Promise<Observation<T>> => {
    let status = "unavailable",
      value: T | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      await acquire(lane);
      try {
        const res = await fetch(url, {
          ...init,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 429) {
          const retry = res.headers.get("retry-after");
          const seconds =
            retry && Number.isFinite(Number(retry))
              ? Math.max(0, Number(retry))
              : Math.max(
                  0,
                  ((retry ? Date.parse(retry) : NaN) - Date.now()) / 1000,
                ) || 2;
          state.next.set(
            lane,
            Math.max(state.next.get(lane) ?? 0, Date.now() + seconds * 1000),
          );
          status = "HTTP 429";
          if (attempt === 0 && seconds <= 5) continue;
        }
        const body = await res.json().catch(() => null);
        if (res.ok && body && !body.error) {
          status = "ok";
          value = body;
        } else if (
          lane === "jup" &&
          [400, 404].includes(res.status) &&
          /NO_ROUTES_FOUND|COULD_NOT_FIND_ANY_ROUTE|TOKEN_NOT_TRADABLE/i.test(
            body?.errorCode ?? body?.error ?? "",
          )
        )
          status = "no route";
        else
          status = res.ok ? "invalid provider response" : "HTTP " + res.status;
      } catch {
        status = "network unavailable";
      }
      break;
    }
    const data = {
      value,
      source: { endpoint, fetchedAt: new Date().toISOString(), status },
    };
    if (ttl) {
      state.cache.set(key, {
        data,
        expires: Date.now() + (value ? ttl : Math.min(ttl, 5000)),
      });
      if (state.cache.size > 512)
        state.cache.delete(state.cache.keys().next().value!);
    }
    return data;
  };
  const p = request();
  if (ttl) state.pending.set(key, p);
  try {
    return await p;
  } finally {
    if (ttl) state.pending.delete(key);
  }
}
