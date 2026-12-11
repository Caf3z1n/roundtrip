import { Attribution } from "./Attribution";
import { sources, type Report } from "@/lib/server";
import { dollars, pct, shortMint } from "@/lib/shared";
import { num } from "@/lib/parse";
import { validation } from "@/lib/validation";
const money = (n: number | null | undefined) =>
  n == null ? "Unavailable" : dollars(n);
const decimal = (n: number | null | undefined) =>
  n == null
    ? "Unavailable"
    : n.toLocaleString("en-US", { maximumFractionDigits: 9 });
export async function Numbers({ r }: { r: Report }) {
  const v = await validation();
  const dec = r.token.value?.decimals ?? r.risk.rpc.value?.decimals;
  return (
    <>
      <p>
        {r.symbol} · {dollars(r.amount)} USDC
      </p>
      <code className="mint">{r.mint}</code>
      <section>
        <h3>Two ways to check</h3>
        <dl>
          <dt>Jupiter round trip</dt>
          <dd>
            {money(r.jup.back)}
            {r.jup.noRoute ? " · no route" : ""}
          </dd>
          <dt>CoinGecko model</dt>
          <dd>{money(r.model?.back)}</dd>
          <dt>Cost gap, model minus Jupiter</dt>
          <dd>{r.gap === null ? "Unavailable" : r.gap.toFixed(3) + " pp"}</dd>
        </dl>
      </section>
      <section>
        <h3>Jupiter quotes</h3>
        <p>
          Exact input, 0.5% execution tolerance. Both quotes are snapshots.
          Network fees and account rent are extra.
        </p>
        {(
          [
            ["Buy", r.jup.buy],
            ["Sell", r.jup.sell],
          ] as const
        ).map(([name, obs]) => (
          <div key={name}>
            <h4>{name}</h4>
            {obs?.value ? (
              <>
                <p>
                  {name === "Buy"
                    ? money(r.amount) +
                      " USDC → " +
                      (dec != null
                        ? decimal(Number(obs.value.outAmount) / 10 ** dec) +
                          " " +
                          r.symbol
                        : obs.value.outAmount + " raw units")
                    : obs.value.inAmount +
                      " raw token units → " +
                      money(r.jup.back) +
                      " USDC"}
                </p>
                <p>
                  {obs.value.routePlan.map((h) => h.swapInfo.label).join(" → ")}
                </p>
                <dl>
                  <dt>Quoted price impact</dt>
                  <dd>
                    {num(obs.value.priceImpactPct) === null
                      ? "Unavailable"
                      : pct(Number(obs.value.priceImpactPct) * 100)}
                  </dd>
                  <dt>Reported pool fees</dt>
                  <dd>
                    {obs.value.routePlan.every(
                      (h) => h.swapInfo.feeAmount != null && h.swapInfo.feeMint,
                    )
                      ? obs.value.routePlan
                          .map(
                            (h) =>
                              h.swapInfo.feeAmount +
                              " raw units of " +
                              shortMint(h.swapInfo.feeMint!),
                          )
                          .join(" + ")
                      : "Breakdown unavailable"}
                  </dd>
                </dl>
                <details>
                  <summary>Quote fields and raw amounts</summary>
                  <pre>{JSON.stringify(obs.value, null, 2)}</pre>
                </details>
              </>
            ) : (
              <p>
                Unavailable
                {obs?.source.status === "no route" ? " · no route" : ""}
              </p>
            )}
          </div>
        ))}
      </section>
      <section>
        <h3>CoinGecko model</h3>
        <p>
          Each side starts at half the listed USD reserve, valued at spot. We
          split each leg across pools until the last dollar earns the same
          return. Both legs use the original snapshot.
        </p>
        <code className="formula">
          out = R × in × (1 − fee) / (R + in × (1 − fee))
        </code>
        {r.model ? (
          <>
            <table>
              <caption>Costs in US dollars at spot</caption>
              <thead>
                <tr>
                  <th>Leg</th>
                  <th>Pool fees</th>
                  <th>Price impact</th>
                  <th>Output</th>
                </tr>
              </thead>
              <tbody>
                {(["buy", "sell"] as const).map((k) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td>{money(r.model![k].fees)}</td>
                    <td>{money(r.model![k].impact)}</td>
                    <td>{money(r.model![k].output)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Estimated purchase · {decimal(r.model.tokens)} {r.symbol}
            </p>
          </>
        ) : (
          <p>Unavailable</p>
        )}
      </section>
      <section>
        <h3>Listed pools</h3>
        <p>
          First page, up to 20 pools. Inactive migrated bonding curves are
          excluded. Fees marked “assumed” use typical venue rates.
        </p>
        {r.pools.value?.length ? (
          r.pools.value.map((p) => (
            <details key={p.address}>
              <summary>
                {p.name} · {p.dex}
              </summary>
              <code className="mint">{p.address}</code>
              <dl>
                <dt>Reserves</dt>
                <dd>{money(p.reserve)}</dd>
                <dt>24h volume</dt>
                <dd>{money(p.volume)}</dd>
                <dt>Fee</dt>
                <dd>
                  {pct(p.fee * 100)}
                  {p.assumed ? " assumed" : " reported"}
                </dd>
                <dt>Opened</dt>
                <dd>{p.created?.slice(0, 10) ?? "Unavailable"}</dd>
              </dl>
            </details>
          ))
        ) : (
          <p>{r.pools.value ? "No pools with listed data." : "Unavailable"}</p>
        )}
      </section>
      <section>
        <h3>Token checks</h3>
        <dl>
          <dt>Spot price</dt>
          <dd>
            {r.token.value?.price != null
              ? "$" + decimal(r.token.value.price)
              : "Unavailable"}
          </dd>
          <dt>24h trading</dt>
          <dd>{money(r.token.value?.volume)}</dd>
          <dt>Holders</dt>
          <dd>{decimal(r.risk.info.value?.holders)}</dd>
          <dt>Top 10 share</dt>
          <dd>
            {r.risk.holders.value == null
              ? "Unavailable"
              : pct(r.risk.holders.value)}
          </dd>
          <dt>Daily average · 7 days</dt>
          <dd>{money(r.risk.candles.value?.week)}</dd>
          <dt>Daily average · 30 days</dt>
          <dd>{money(r.risk.candles.value?.month)}</dd>
          {(["mintAuthority", "freezeAuthority"] as const).map((k) => (
            <div className="dlpair" key={k}>
              <dt>{k === "mintAuthority" ? "Can issue more" : "Can freeze"}</dt>
              <dd>
                {r.risk.rpc.value
                  ? r.risk.rpc.value[k]
                    ? "Yes"
                    : "No"
                  : "Unavailable"}
              </dd>
            </div>
          ))}
          <dt>Supply (raw units)</dt>
          <dd>{r.risk.rpc.value?.supply ?? "Unavailable"}</dd>
        </dl>
        <p>
          Holder accounts may include exchanges and pools. Volume compares
          complete UTC days.
        </p>
      </section>
      <section>
        <h3>How to read the verdict</h3>
        <p>
          Easy to exit up to 3% cost. Costly to exit above 3% through 15%. Hard
          to exit above 15% or when Jupiter explicitly finds no route. A
          provider outage alone gives no evidence of a missing route.
        </p>
      </section>
      <section>
        <h3>Model accuracy</h3>
        {v?.summary.medianAbsPp != null ? (
          <p>
            Across {v.summary.paired} of {v.summary.attempted} token–amount
            pairs, median absolute error was {v.summary.medianAbsPp.toFixed(2)}{" "}
            percentage points. {pct((v.summary.within2 ?? 0) * 100)} were within
            2 points. The median per-token error across the three amounts was{" "}
            {v.summary.medianTokenPp?.toFixed(2)} points. Measured{" "}
            {v.date.slice(0, 10)}.
          </p>
        ) : (
          <p>Unavailable</p>
        )}
      </section>
      <section>
        <h3>Sources &amp; fetch times</h3>
        {sources(r).map(([label, s]) => (
          <details key={label}>
            <summary>
              {label} · {s.status === "ok" ? "received" : "unavailable"}
            </summary>
            <p>{s.endpoint}</p>
            <time>{s.fetchedAt}</time>
            <p>{s.status}</p>
          </details>
        ))}
      </section>
      <footer>
        <Attribution />
      </footer>
    </>
  );
}
