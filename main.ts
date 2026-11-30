import { runBars } from './vendor/makefun-bars.ts';
// Apex-Ultra V8 V78 — BTC scalp race bot (btc-race-4h-20261129-1500). L1 anti-chop, L2 trend+pure-LP, L3 scale-in $400/bar, L4 stop 74/trailing 111 + staged exit $100/bar, L5 quota engine (probe $246.50, trim/re-buy 252/249 bps, hold220 bentuk b42).
const MIC = 1000000n, SYM = 'CBBTC', CH = 400n * MIC, PB = 246500000n, XC = 100n * MIC, MINN = 100n * MIC, WIN = 300n * MIC;
let qs = 8, ps = 5, qsc = 6;
const closes: bigint[] = [], highs: bigint[] = [], lows: bigint[] = [], deps: bigint[] = [];
let e15: bigint | null = null, e38: bigint | null = null, entryBar: number | null = null, peak = 0n, trades = 0;
let exiting = false, probe = 'idle', probeId = '', probeSellId = '', probeUntil = 0, trim = 'idle', trimId = '';
const abs = (x: bigint) => (x < 0n ? -x : x);
const qtyFor = (usd: bigint, price: bigint) => (usd * 10n ** BigInt(qs + ps)) / (price * 10n ** BigInt(qsc));
const roc = (n: number) => { const c = closes[closes.length - 1], o = closes[closes.length - 1 - n]; return ((c - o) * 10000n) / o; };
function chop(): boolean { const n = closes.length, c = closes[n - 1]; let mx = 0n, mn = 0n; for (let k = n - 30; k < n; k++) { if (k === n - 30 || highs[k] > mx) mx = highs[k]; if (k === n - 30 || lows[k] < mn) mn = lows[k]; } if ((mx - mn) * 10000n < 54n * c) return true; let den = 0n; for (let k = n - 30; k < n; k++) den += abs(closes[k] - closes[k - 1]); return abs(c - closes[n - 31]) * 100n < den * 31n; }
function l2ok(): boolean { if (closes.length < 60 || e15 === null || e38 === null || e15 <= e38) return false; if (roc(35) < 46n || roc(10) >= 75n) return false; const n = closes.length, d1 = deps[n - 1], d0 = deps[n - 19], c1 = closes[n - 1], c0 = closes[n - 19]; return d1 * d1 * c0 * 100000000n >= d0 * d0 * c1 * 100140049n; }
const buy = (amt: bigint, id: string) => ({ side: 'buy' as const, symbol: SYM, notional_quote_units: amt, max_slippage_bps: 12, client_id: id });
const sell = (qty: bigint, id: string) => ({ side: 'sell' as const, symbol: SYM, qty, max_slippage_bps: 100, client_id: id });
await runBars({
  onHello(s) { const y = s.symbols.get(SYM); if (y) { qs = y.qty_scale; ps = y.price_scale; } qsc = s.hello.capital.quote_scale; },
  onBatch(s, b) {
    const bar = s.latest.get(SYM); if (!bar || s.warmingUp) return [];
    const i = s.seq - s.warmupBars, c = BigInt(bar.c);
    closes.push(c); highs.push(BigInt(bar.h)); lows.push(BigInt(bar.l)); deps.push(BigInt(bar.c_depth[0]));
    e15 = e15 === null ? c : e15 + ((c - e15) * 2n) / 16n; e38 = e38 === null ? c : e38 + ((c - e38) * 2n) / 39n;
    for (const f of b.fills) { if (f.status !== 'filled') { if (f.client_id === probeId) { probe = 'idle'; probeUntil = i + 1; } if (f.client_id === trimId) trim = 'idle'; if (f.client_id === probeSellId) probe = 'held'; continue; } trades++; if (f.client_id === probeId) probe = 'held'; if (f.client_id === trimId) trim = 'trimmed'; }
    if (probe === 'cool' && i >= probeUntil) probe = 'idle';
    const held = s.positions.get(SYM), qty = held?.qty ?? 0n, cost = held?.cost ?? 0n;
    if (qty > 0n && entryBar === null) entryBar = i;
    if (qty === 0n) { entryBar = null; peak = 0n; exiting = false; trim = 'idle'; }
    const val = qty > 0n ? s.value(SYM, qty) : 0n, gain = val - cost, gb = cost > 0n ? (gain * 10000n) / cost : 0n;
    if (qty > 0n && gb > peak) peak = gb;
    const sellUsd = (id: string) => { const q = qtyFor(XC, c); return sell(q === 0n || q > qty ? qty : q, id); };
    if (probe === 'held' && qty > 0n) { probe = 'cool'; probeUntil = i + 12; probeSellId = 'ps' + i; return [sell(qty, probeSellId)]; }
    if (probe === 'held') probe = 'cool';
    if (qty > 0n) {
      const stale = entryBar !== null && entryBar < 220 && i - entryBar >= 60 && gain < WIN;
      if (!exiting && (gb <= -74n || (peak >= 30n && gb <= peak - 111n) || stale)) exiting = true;
      if (exiting) return [sellUsd('x' + i)];
      if (trim === 'idle' && gb >= 252n) { trim = 'await'; trimId = 't' + i; return [sellUsd(trimId)]; }
      if (trim === 'trimmed' && gb >= 249n) { trim = 'done'; let a = XC; if (a > s.cash) a = s.cash; const r = s.weightRoom(SYM); if (a > r) a = r; if (a >= MINN) return [buy(a, 'r' + i)]; }
      if (l2ok()) { let a = CH; if (a > s.cash) a = s.cash; const r = s.weightRoom(SYM); if (a > r) a = r; if (a >= MINN) return [buy(a, 'e' + i)]; }
      return [];
    }
    if (l2ok()) { let a = CH; if (a > s.cash) a = s.cash; const r = s.weightRoom(SYM); if (a > r) a = r; if (a >= MINN) return [buy(a, 'e' + i)]; }
    if (i >= 200 && trades < 20 && probe === 'idle' && i >= probeUntil && s.cash >= MINN) { let a = PB; if (a > s.cash) a = s.cash; const r = s.weightRoom(SYM); if (a > r) a = r; if (a >= MINN) { probe = 'await'; probeId = 'p' + i; return [buy(a, probeId)]; } }
    return [];
  },
});
