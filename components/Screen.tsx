import { Attribution } from "./Attribution";
import { discover, report } from "@/lib/server";
import { dollars, pct } from "@/lib/shared";
import { Controls, Drawer, Share } from "./Tools";
import { Icon } from "./Icons";
import { Numbers } from "./Numbers";
export async function Screen({
  mint,
  amount,
}: {
  mint: string;
  amount: number;
}) {
  const [r, trending] = await Promise.all([report(mint, amount), discover()]);
  const loss = r.back === null ? null : amount - r.back;
  const kept = r.back === null ? 0 : Math.max(0, Math.min(1, r.back / amount));
  const logo = r.token.value?.image ?? r.risk.info.value?.image;
  const path = "/t/" + mint + "?amount=" + amount;
  return (
    <main className="shell">
      <header className="mast">
        <a className="brand" href="/">
          <span className="brandmark">
            <Icon name="loop" size={23} />
          </span>
          Round Trip
        </a>
        <Share path={path} />
      </header>
      <div className="intro">
        <h1>
          Before you buy<span>.</span>
        </h1>
        <p>See what you’d get back if you sold a Solana token right away.</p>
      </div>
      <Controls
        key={path}
        mint={mint}
        amount={amount}
        trending={trending.value}
      />
      <section className="ticket" aria-label="Round trip result">
        <div className="ticketbody">
          <div className="quotehead">
            <div className="asset">
              {logo?.startsWith("https://") ? (
                <img
                  src={logo}
                  width="30"
                  height="30"
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="tokenmonogram">{r.symbol.slice(0, 1)}</span>
              )}
              <strong>{r.symbol}</strong>
            </div>
            <span className="source">
              <i />
              {r.method}
            </span>
          </div>
          <div className="backlabel">
            {r.back === null ? "Immediate resale" : "You get back about"}
          </div>
          <div className="numberrow">
            <strong className={r.back === null ? "missing" : ""}>
              {r.back === null ? "Unavailable" : dollars(r.back)}
            </strong>
            {r.back !== null && (
              <span>of {dollars(amount, amount % 1 !== 0)}</span>
            )}
          </div>
          {r.back !== null && (
            <>
              <div
                className="bar"
                role="img"
                aria-label={
                  dollars(r.back) + " returned from " + dollars(amount)
                }
              >
                <div style={{ width: kept * 100 + "%" }} />
              </div>
              <div className="legend">
                <span>
                  <i />
                  Returned
                </span>
                <span>
                  <i />
                  {loss !== null && loss < 0
                    ? "Quoted gain"
                    : "Round-trip cost"}
                </span>
              </div>
            </>
          )}
          <div className="ticketline" />
          <div className="outcome">
            <span
              className={
                "verdict " +
                (r.verdict === "Easy to exit"
                  ? "easy"
                  : r.verdict === "Costly to exit"
                    ? "costly"
                    : r.verdict === "Hard to exit"
                      ? "hard"
                      : "")
              }
            >
              <Icon
                size={14}
                name={r.verdict === "Easy to exit" ? "check" : "alert"}
              />
              {r.verdict}
            </span>
            {r.cost !== null && (
              <strong>
                {pct(Math.abs(r.cost))} {r.cost < 0 ? "gain" : "cost"}
              </strong>
            )}
          </div>
          {r.jup.back === null && (
            <p className="note">
              {r.jup.noRoute
                ? "Jupiter found no round-trip route."
                : "Jupiter quotes are unavailable."}
              {r.model ? " The amount shown is a pool estimate." : ""}
            </p>
          )}
          {r.warnings.length > 0 && (
            <ul className="warnings">
              {r.warnings.map((w) => (
                <li key={w}>
                  <Icon name="alert" size={14} />
                  {w}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Drawer>
          <Numbers r={r} />
        </Drawer>
      </section>
      <footer>
        <div className="footmark">
          <span /> <Icon name="loop" size={13} /> <span />
        </div>
        <Attribution />
      </footer>
    </main>
  );
}
