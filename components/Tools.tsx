"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  PRESETS,
  dollars,
  parseAmount,
  shortMint,
  type TokenChoice,
} from "@/lib/shared";
import { Icon } from "./Icons";
export function Share({ path }: { path: string }) {
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState("");
  async function copy() {
    const url = new URL(path, location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch {
      setManual(url);
      setMessage("Copy the link below");
    }
  }
  return (
    <div className="share">
      <button type="button" onClick={copy}>
        <Icon name="share" size={15} />
        <span>Share</span>
      </button>
      {message && (
        <div className="shareStatus" role="status">
          {message}
          {manual && (
            <input
              readOnly
              value={manual}
              onFocus={(e) => e.target.select()}
              aria-label="Shareable link"
            />
          )}
        </div>
      )}
    </div>
  );
}
export function Controls({
  mint,
  amount,
  trending,
}: {
  mint: string;
  amount: number;
  trending: TokenChoice[] | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [results, setResults] = useState<TokenChoice[] | null>(null);
  const [custom, setCustom] = useState(!PRESETS.some((a) => a === amount));
  const [value, setValue] = useState(String(amount));
  const request = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  function go(m: string, a: number) {
    request.current?.abort();
    setBusy(false);
    setResults(null);
    setError("");
    start(() => router.push("/t/" + m + "?amount=" + a, { scroll: false }));
  }
  async function search(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) {
      field.current?.focus();
      return;
    }
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    setBusy(true);
    setError("");
    setResults(null);
    try {
      const res = await fetch("/api/tokens?q=" + encodeURIComponent(query), {
          signal: abort.signal,
        }),
        data = await res.json();
      if (!res.ok) throw Error(data.message);
      if (data.mint) {
        go(data.mint, amount);
        return;
      }
      if (!data.tokens.length) {
        setError("No matching token. Try its mint address.");
        return;
      }
      setResults(data.tokens);
    } catch (e) {
      if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : "Search unavailable.");
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  return (
    <section
      className="controls"
      aria-label="Choose token and purchase amount"
      aria-busy={pending}
    >
      <form onSubmit={search}>
        <label className="label" htmlFor="token">
          Solana token
        </label>
        <div className="searchbox">
          <Icon name="search" />
          <input
            id="token"
            ref={field}
            autoComplete="off"
            value={q}
            onChange={(e) => {
              request.current?.abort();
              setBusy(false);
              setQ(e.target.value);
              setResults(null);
              setError("");
            }}
            placeholder="Token name, ticker or mint"
            maxLength={64}
          />
          <button
            type="submit"
            aria-label="Find token"
            disabled={busy || pending}
          >
            <Icon name="arrow" />
          </button>
        </div>
      </form>
      {results && (
        <div className="matches">
          <div className="flex">
            <strong>Choose a token</strong>
            <button
              onClick={() => setResults(null)}
              aria-label="Close search results"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          {results.map((t) => (
            <button key={t.mint} onClick={() => go(t.mint, amount)}>
              <span>
                {t.name} <b>{t.symbol}</b>
              </span>
              <code>{shortMint(t.mint)}</code>
            </button>
          ))}
        </div>
      )}
      <div className="trending">
        <span>
          <Icon name="trend" size={14} /> Trending
        </span>
        {trending?.slice(0, 3).map((t) => (
          <button
            key={t.mint}
            title={t.name + " · " + t.mint}
            onClick={() => go(t.mint, amount)}
          >
            {t.symbol}
          </button>
        ))}
        {!trending?.length && <small>Unavailable</small>}
      </div>
      <div className="label">Buy amount</div>
      <div className="presets">
        {PRESETS.map((n) => (
          <button
            key={n}
            aria-pressed={!custom && amount === n}
            onClick={() => {
              setCustom(false);
              go(mint, n);
            }}
          >
            {dollars(n, false)}
          </button>
        ))}
        <button
          aria-pressed={custom}
          onClick={() => {
            setCustom(true);
            setError("");
          }}
        >
          Custom
        </button>
      </div>
      {custom && (
        <form
          className="custom"
          onSubmit={(e) => {
            e.preventDefault();
            const n = parseAmount(value);
            if (n === null) {
              setError("Enter $1–$10,000 with up to two decimals.");
              return;
            }
            go(mint, n);
          }}
        >
          <label htmlFor="amount">USDC</label>
          <input
            id="amount"
            aria-label="Custom amount in USDC"
            type="number"
            min="1"
            max="10000"
            step=".01"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button>Check amount</button>
        </form>
      )}
      <div role="status" className="feedback">
        {error ||
          (busy
            ? "Finding tokens…"
            : pending
              ? "Checking this round trip…"
              : "")}
      </div>
    </section>
  );
}
export function Drawer({ children }: { children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(
    () => () => {
      if (dialog.current?.open) document.body.style.overflow = "";
    },
    [],
  );
  return (
    <>
      <button
        className="numbers"
        onClick={() => {
          dialog.current?.showModal();
          document.body.style.overflow = "hidden";
        }}
      >
        <span>
          <Icon name="layers" size={16} />
          Show the numbers
        </span>
        <Icon name="arrow" size={16} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="drawer-title"
        onClose={() => {
          document.body.style.overflow = "";
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <article className="sheet">
          <header>
            <h2 id="drawer-title">The numbers</h2>
            <button
              aria-label="Close numbers"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </header>
          {children}
        </article>
      </dialog>
    </>
  );
}
