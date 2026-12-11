# Round Trip

**Live:** https://roundtrip-sooty.vercel.app · **Demo video (2:03):** https://youtu.be/X-9-E1kYRqI · **Blink:** paste `https://roundtrip-sooty.vercel.app/t/<mint>` in a Blink-aware wallet or client (Action endpoint `/api/actions/roundtrip/<mint>`, rules in `/actions.json`).

Before buying a Solana token, check what an immediate sale would return. Enter a ticker or mint, pick a dollar amount, and read one number. The headline uses two live Jupiter quotes when available. “Show the numbers” opens the independent CoinGecko estimate, the costs of each leg, the gap between methods, and the source and fetch time behind each input.

Round Trip is for someone deciding whether a token is easy to get out of at their intended purchase size. It requires no wallet connection on the web. All dollar amounts use USDC at $1.

## Try it locally

Use Node.js 24 LTS and npm. From the project folder, install dependencies and create `.env` from `.env.example` on first setup. Keep an existing configured `.env`.

```sh
npm ci
npm run dev
```

Open [Round Trip on localhost](http://127.0.0.1:3130). The initial example checks $200 of JUP. Search results show a short mint alongside each ticker so you can distinguish tokens with similar names. Share copies a link with the mint and exact amount. Both development and production start commands bind to loopback on port 3130.

| Environment variable | Use |
| --- | --- |
| `COINGECKO_API_KEY` | Server-side CoinGecko key. Put the value only in the local environment. |
| `COINGECKO_PLAN` | `pro` by default. Set `demo` for a Demo key. The server selects the matching API host and key header. |
| `SOLANA_RPC_URL` | Optional mainnet RPC. Defaults to `https://api.mainnet-beta.solana.com`. Custom RPC URLs stay on the server. |
| `NEXT_PUBLIC_SITE_URL` | Optional origin for absolute share images and Action icons. Use `http://127.0.0.1:3130` for this local project. |

```sh
npm run typecheck
npm test
npm run build
npm start
```

The build scans every file under `.next/static` for the configured key and CoinGecko credential header names. The offline tests use real trimmed responses in `tests/fixtures/`, including an unsigned Jupiter swap. To recapture those responses intentionally, run `node --env-file=.env scripts/capture.mjs`.

## Reading the answer

| Verdict | Round-trip cost at the chosen amount |
| --- | --- |
| Easy to exit | Up to and including 3% |
| Costly to exit | Above 3% through 15% |
| Hard to exit | Above 15%, or Jupiter explicitly reports no route on either leg |

Cost equals `100 × (amount paid − USDC returned) / amount paid`. An explicit missing route takes priority over the model verdict. The page may still show the labelled CoinGecko estimate. During a Jupiter outage, the page uses the model if available. If neither source can price the round trip, the amount and cost are unavailable.

Warnings appear in this order, capped at three. A remaining freeze authority, a remaining mint authority, a single listed pool with positive reserves, at least 50% held by the top ten accounts, a 7-day daily volume average below 30% of the 30-day average, and a largest pool younger than three days. Both averages require a complete 30-day UTC window and exclude today.

## How CoinGecko API is used

The base URL is `https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`, or `https://api.coingecko.com/api/v3` with `x-cg-demo-api-key`. The following paths use `N = /onchain/networks/solana`. Each endpoint was checked live with the Pro key.

| Endpoint | What it feeds |
| --- | --- |
| `N/tokens/{mint}?include=top_pools` | Spot price, decimals, token identity, image and 24-hour volume. Spot price translates model output into token units. |
| `N/tokens/{mint}/pools` | First page of listed pools with USD reserves, trading volume, creation time and DEX relationships. Both model legs and liquidity warnings use this snapshot. |
| `N/tokens/{mint}/info` | Token profile, image, holder count and identity fallback. Authorities in the warnings come from RPC. |
| `N/tokens/{mint}/top_holders` | Sum of the reported supply percentages for ranks 1–10. Accounts may belong to pools, exchanges or custodians. |
| `N/tokens/{mint}/ohlcv/day?aggregate=1&limit=31&currency=usd&include_empty_intervals=true` | Token-wide daily USD trading volume for the 7-day and 30-day averages. A missing day makes the comparison unavailable. |
| `N/trending_pools?include=base_token,quote_token` | Trending chips and validation candidates. Included token records supply mint addresses and symbols. |
| `/onchain/search/pools?network=solana&query=…&include=base_token,quote_token` | Matches both sides of each pool, removes duplicate mints and prioritizes exact ticker matches. Verified for BONK, JUP and WIF. |

The server shares a 512-entry LRU and concurrent-request deduplication within each process. Successful observations keep their original fetch timestamp for 55 seconds. CoinGecko requests start at least 610 ms apart on Pro and 2.2 s apart on Demo. Jupiter requests start at least 1.1 s apart, including swap builds. A 429 pauses the provider lane.

### Pool estimate

Both legs approximate pools with a constant-product curve. Each side has depth `R = listed reserve in USD / 2`. For an allocation `x` and fractional fee `f`, output at spot value is `R × x × (1 − f) / (R + x × (1 − f))`. Water-filling splits a leg to equalize marginal output. The model uses the buy output as the full sell input against the original snapshot, matching how two independent quotes observe the market before any purchase executes.

The drawer breaks each leg into input fees and the remaining loss from price impact. It identifies assumed fees per pool. When a fee is missing, Raydium, Raydium CLMM/CP and PumpSwap use 0.25%. Other venues use 0.30%. The model drops a Pump.fun curve when a funded migrated Raydium or PumpSwap pool exists. The calculation adapts the author's previous pool parser, fee table and water-filling model.

## How Solana is used

The server reads SPL Token and Token-2022 mint accounts with `getAccountInfo` and `encoding: "jsonParsed"` for mint authority, freeze authority, raw supply and decimals. The default RPC is Solana mainnet-beta.

1. Jupiter Lite `GET /swap/v1/quote` quotes USDC → token with six USDC decimals, `ExactIn` and a 0.50% execution tolerance.
2. A second quote uses the first quote’s exact integer `outAmount` to price token → USDC. It supplies the headline. The model's dollar estimate does not enter either quote.
3. The Action POST passes the buy quote and the requested public account to `https://lite-api.jup.ag/swap/v1/swap`. The server decodes the returned versioned transaction and checks the fee payer, required signer count and empty signatures. The returned transaction prepares **only the purchase**. The resale is a quote.

`/actions.json` maps `/t/*` to `/api/actions/roundtrip/*`. GET returns three priced presets and a custom-amount action. POST takes `?amount=…` and JSON `{"account":"<public key>"}`. Valid purchases span $1–$10,000 with up to two decimal places. GET, POST, preflight and the manifest use Action CORS headers, spec version 2.4, and mainnet CAIP-2 ID `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`. Shared pages render on the server. Their PNG share cards include the selected dollar amount and source attribution.

With the local production or development server running, use `node --env-file=.env scripts/verify-action.mjs`. It checks a public wallet’s USDC balance via `getTokenAccountsByOwner`, calls the local Action, decodes the unsigned purchase, and calls `simulateTransaction` with `sigVerify: false` and `replaceRecentBlockhash: true`. The 11 December check simulated a $50 JUP purchase successfully at slot 480132889, consuming 96,471 units. No signature or broadcast is involved. [Public wallet on Solscan](https://solscan.io/account/53unSgGWqEWANcPYRF35B2Bgf8BkszUtcccKiXwGGLyr) · [Action specification and SDK](https://github.com/solana-developers/solana-actions) · [Jupiter quote fields](https://developers.jup.ag/docs/guides/how-to-build-a-custom-swap-with-metis)

The official open-source Blink Inspector can run locally as a Next.js app. Its inspection functions also work from Node. We ran the upstream manifest, GET and POST structure checks against loopback. All three returned HTTP 200 with a valid structure. [Inspector source and local setup](https://github.com/solana-developers/blinks-xyz/tree/4134d6020a666c4236de1dfef023da3c320240b3)

## Validation results

Run `node --env-file=.env scripts/validate.mjs` to write a fresh `data/validation.json`. Results below cover **11 December 2026, 08:10:05–08:13:02 UTC**. The sample included JUP, BONK and WIF plus 22 distinct trending tokens. Six were selected for a reported market cap below $5 million. The forward and return quotes were paired by raw token amount.

| Buy size | Paired / attempted | Median absolute cost error | Within ±2 percentage points |
| --- | ---: | ---: | ---: |
| $50 | 25 / 25 | 0.71 pp | 23 / 25 |
| $200 | 25 / 25 | 0.80 pp | 23 / 25 |
| $1,000 | 25 / 25 | 1.10 pp | 19 / 25 |
| **All** | **75 / 75** | **0.94 pp** | **65 / 75 (86.7%)** |

The median of the 25 per-token median absolute errors was **0.80 pp**. Coverage was **100%** in this sample. For a $1,000 LDR purchase the model returned $857.80, while Jupiter quoted $840.71. At $200 in JUP, the two values were $198.76 and $199.75. The JSON contains unrounded amounts, errors, mint addresses, endpoints, timestamps and unavailable statuses for each run. [Full comparison](data/validation.json)

## Limitations

- Two current quotes approximate an immediate sale. Price changes, the purchase itself, execution tolerance, competing trades, network fees and token-account rent can change actual proceeds. A one-minute future price is unknown.
- Pool coverage is limited to the first page of up to 20 pools. Concentrated liquidity, dynamic fees, bonding curves, transfer fees, quote-asset conversion and multihop routing can differ materially from the equal-sided model.
- The validation is a short trending-market snapshot. Rare unroutable tokens or future market conditions can have different coverage and larger errors. The model verdict and successful simulation do not establish that a token is safe.
- Some on-chain endpoints require a paid CoinGecko plan. The app reports unavailable fields on missing data or access errors. Demo host/header selection is implemented, but the live verification used Pro.
- Caches and pacing are per server process. The intended setup is a single local server. A wallet or social preview crawler outside this computer cannot reach a loopback link.

## Optional Solscan bookmark

Save the following line as a bookmark URL. While the local app is running, click the bookmark on a mainnet Solscan token page to check a $200 purchase. It reads the mint from the current URL.

```javascript
javascript:(()=>{const u=new URL(location.href),m=u.pathname.match(/^\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/);if(u.hostname==="solscan.io"&&m&&[null,"mainnet","mainnet-beta"].includes(u.searchParams.get("cluster")))window.open("http://127.0.0.1:3130/t/"+m[1]+"?amount=200","_blank","noopener,noreferrer");else alert("Open a mainnet Solscan token page first.")})()
```

## Screenshots

![Round Trip walkthrough](docs/roundtrip.gif)

| | | |
| --- | --- | --- |
| ![Easy to exit: JUP, $200](docs/screenshots/1-easy-jup.png) | ![Costly to exit: a trending token, $1,000](docs/screenshots/2-costly-trending.png) | ![Show the numbers drawer](docs/screenshots/3-numbers-drawer.png) |
| ![Search by ticker](docs/screenshots/4-search.png) | ![Share card](docs/screenshots/5-share-card.png) | |

Screens captured at 390 px on 11 December 2026 from live data; values change with the market.

### Demo video

`docs/demo.mp4` (2:03, 1920×1080, English captions, live data) shows the app in a phone frame beside the evidence: validation summary, share card, the Action GET response, and the POST transaction with its `simulateTransaction` result. It is recorded by `scripts/demo-video.mjs` against a running server and kept out of git (see `.gitignore`).

## Three-minute demo

| Time | On screen |
| --- | --- |
| 0:00–0:35 | Open the home page. Read the $200 JUP return and verdict aloud. Show how a person can see the cost before connecting a wallet. |
| 0:35–1:10 | Open [the LDR example](http://127.0.0.1:3130/t/63SErNtBMa4oM2P2QFFu62YTzuNQCtxwBufH5rLHpump?amount=200). Switch from $200 to $1,000 to see how the price of exiting changes with size. Read the live result. |
| 1:10–1:50 | Open “Show the numbers”. Compare model and Jupiter, expand one pool, and show its fee assumption and source time. Scroll to the measured accuracy. |
| 1:50–2:20 | Use Share. Open the link and its amount-specific PNG. Search WIF and show the ticker and mint together. |
| 2:20–3:00 | Show the Action GET with preset quotes and the custom button. Run the local verification script and show the unsigned transaction and simulation result. |

## Built during the hackathon

All code was written during the Long Tail hackathon (Consumer Apps track). First commit: **2026-12-11**. The round-trip model was adapted from the author's own Haircut project, built earlier in the same hackathon.

[Powered by CoinGecko API](https://www.coingecko.com/en/api/) · [On-chain data provided by GeckoTerminal](https://www.geckoterminal.com)
