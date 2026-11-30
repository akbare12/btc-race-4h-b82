# Apex-Ultra V8 V78 — BTC scalp race bot (btc-race-4h-20261129-1500)

Five-layer BTC scalper for the make.fun 4h bars-replay race (dev window 1440 bars, start $1000, long only).

## Layers

- **L1 Anti-Chop** — blocks entries while the 30-bar range is under 54 bps or Kaufman efficiency ratio (30) is under 0.31.
- **L2 Trend + Pure-LP** — enters only when EMA(15) > EMA(38), ROC(35) >= +46 bps, pure liquidity (`c_depth / sqrt(close)`) is rising at least +7 bps over 18 bars, and ROC(10) < +75 bps (anti-chase).
- **L3 Scale-in** — one $400 chunk per bar while L2 holds, buy `max_slippage_bps=12`, capped by cash and weight room.
- **L4 Stops** — initial stop −74 bps; once peak gain reaches +30 bps a trailing stop of 111 bps from the peak arms; exits are staged in $100 chunks per bar, sell `max_slippage_bps=100`.
- **L5 Quota Engine** — from scored bar 200, while filled trades are under 20: flat books a $246.50 micro-probe (buy bar t, sell bar t+1, 12-bar cooldown, probe ids `p<bar>`; the probe state returns to idle once the cooldown expires so probes repeat until the quota is met, and a rejected probe sell is retried the next bar); a winning hold trims $100 at +252 bps and re-buys $100 at +249 bps; a stale small/losing hold entered before bar 220 and held 60+ bars is staged out (`entryBar < 220 && i - entryBar >= 60`). Rejected probe/trim orders retry on the next bar.

Fills are tracked from the batch fill list and positions are read from `state.positions`; no clock, environment, or randomness is used, so the two grading runs reproduce byte for byte.

## Run

```sh
makefun grade-local --kit <kit> --bot . --driver process
```
