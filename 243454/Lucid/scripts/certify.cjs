// Proposes an exact optimal shared lottery (BigInt simplex) and writes a certificate.
// Usage: node scripts/certify.cjs <atlas> <silent|iris|echo> [--amended]
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const [file, channel, flag] = process.argv.slice(2);
process.env.ATLAS_FILE = file;
const { atlas, search } = require("../dist/logic");
const amended = flag === "--amended";
if (amended) {
  const alt = atlas.worlds
    .filter((w) => w.link === "clear")
    .map((w) => ({ ...w, id: w.id + "~lost", link: "lost" }));
  atlas.worlds.push(...alt);
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const F = (n, d = 1n) => {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return [n / g, d / g];
};
const sub = (a, b) => F(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const mul = (a, b) => F(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => F(a[0] * b[1], a[1] * b[0]);
const add = (a, b) => F(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const less = (a, b) => a[0] * b[1] < b[0] * a[1];
const text = (a) => a[0] + "/" + a[1];
const all = search(channel).leaders;
const cases = atlas.worlds.map((w) => w.id);
const base = {
  atlasSha256: createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
  channel,
  amended,
  cases,
};
function print(doc) {
  console.log(JSON.stringify(doc, null, 2));
}
if (!all.length) print({ ...base, status: "No safe policy" });
else {
  // A dominated score vector can be replaced by its dominator in any lottery.
  const front = all.filter(
    (a) => !all.some((b) => b !== a && b.pay.every((v, i) => v >= a.pay[i])),
  );
  const n = cases.length;
  const m = front.length;
  // max sum(y) subject to (S+1) y <= 1
  const T = front.map((p, j) => [
    ...p.pay.map((v) => F(BigInt(v + 1))),
    ...front.map((_, k) => F(k === j ? 1n : 0n)),
    F(1n),
  ]);
  const z = [...cases.map(() => F(-1n)), ...front.map(() => F(0n)), F(0n)];
  const basis = front.map((_, j) => n + j);
  for (;;) {
    const col = z.slice(0, -1).findIndex((v) => v[0] < 0n); // Bland's rule
    if (col < 0) break;
    let row = -1;
    let best;
    for (let i = 0; i < m; i++) {
      if (T[i][col][0] <= 0n) continue;
      const r = div(T[i][n + m], T[i][col]);
      if (row < 0 || less(r, best) || (!less(best, r) && basis[i] < basis[row]))
        [row, best] = [i, r];
    }
    const pivot = T[row][col];
    T[row] = T[row].map((v) => div(v, pivot));
    for (const r of [...T.filter((_, i) => i !== row), z]) {
      const f = r[col];
      if (f[0]) r.forEach((v, k) => (r[k] = sub(v, mul(f, T[row][k]))));
    }
    basis[row] = col;
  }
  const shifted = div(F(1n), z[n + m]);
  const value = sub(shifted, F(1n));
  const q = cases.map((_, w) => {
    const i = basis.indexOf(w);
    return i < 0 ? F(0n) : mul(T[i][n + m], shifted);
  });
  const p = front.map((_, j) => mul(z[n + j], shifted));
  const tickets = p.reduce((l, x) => (l * x[1]) / gcd(l, x[1]), 1n);
  const entries = front
    .map((x, j) => ({
      tickets: String(mul(p[j], F(tickets))[0]),
      probability: text(p[j]),
      pay: x.pay,
      policy: x.policy,
    }))
    .filter((e) => e.tickets !== "0");
  const expected = cases.map((_, w) =>
    text(
      front.reduce((s, x, j) => add(s, mul(p[j], F(BigInt(x.pay[w])))), F(0n)),
    ),
  );
  print({
    ...base,
    status: "OK",
    distinctSafeVectors: all.length,
    bestPureFloor: all[0].floor,
    value: text(value),
    totalTickets: String(tickets),
    entries,
    worldWeights: q.map(text),
    expected,
  });
}
