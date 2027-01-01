// Independent certificate checker: imports no production code.
// Usage: node scripts/check.cjs <atlas> <certificate>
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const [file, certFile] = process.argv.slice(2);
const raw = fs.readFileSync(file);
const atlas = JSON.parse(raw);
const cert = JSON.parse(fs.readFileSync(certFile, "utf8"));
function must(ok, statement) {
  if (ok) return;
  console.log("REJECTED: " + statement);
  process.exit(1);
}
const sha = createHash("sha256").update(raw).digest("hex");
must(cert.atlasSha256 === sha, "certificate belongs to this atlas");
must(["silent", "iris", "echo"].includes(cert.channel), "known channel");
const H = atlas.weights.length;
const worlds = [...atlas.worlds].sort((a, b) => (a.id < b.id ? -1 : 1));
if (cert.amended)
  for (const w of [...worlds])
    if (w.link === "clear")
      worlds.push({ ...w, id: w.id + "~lost", link: "lost" });
must(
  JSON.stringify(cert.cases) === JSON.stringify(worlds.map((w) => w.id)),
  "case order is complete",
);
// Returns {points, broken, done} or {need: historyKey}.
function run(w, table) {
  const did = { iris: "", echo: "" };
  let points = 0;
  let missed = false;
  for (let t = 0; t < H; t++) {
    const now = {};
    for (const seat of ["iris", "echo"]) {
      let heard = "_";
      const receiver = cert.channel !== "silent" && cert.channel !== seat;
      if (receiver && t >= atlas.sendAfter)
        heard =
          w.link === "lost" ? "?" : did[cert.channel][atlas.sendAfter - 1];
      const key = `${seat}/${w[seat].slice(0, t + 1)}/${did[seat]}/${heard}`;
      if (table[key] !== 0 && table[key] !== 1) return { need: key, points, t };
      now[seat] = table[key];
    }
    did.iris += now.iris;
    did.echo += now.echo;
    const tile = w.tiles[t][2 * now.iris + now.echo];
    if (tile === "X" || (tile === "-" && missed))
      return { broken: true, points };
    missed = tile === "-";
    if (tile === "+") points += atlas.weights[t];
  }
  return { points, t: H };
}
const frac = (s) => {
  must(/^\d+\/[1-9]\d*$/.test(s), "well-formed fraction " + s);
  return s.split("/").map(BigInt);
};
const [vn, vd] = frac(cert.value);
const total = BigInt(cert.totalTickets);
let used = 0n;
const sums = worlds.map(() => 0n);
cert.entries.forEach((e, j) => {
  const k = BigInt(e.tickets);
  must(k > 0n, `entry ${j} has positive tickets`);
  used += k;
  worlds.forEach((w, i) => {
    const r = run(w, e.policy);
    must(!r.need && !r.broken, `entry ${j} is safe in ${w.id}`);
    must(r.points === e.pay[i], `entry ${j} score in ${w.id}`);
    sums[i] += k * BigInt(r.points);
  });
});
must(total > 0n && used === total, "tickets add to the total");
sums.forEach((s, i) =>
  must(s * vd >= vn * total, `lower bound holds in ${worlds[i].id}`),
);
const q = cert.worldWeights.map(frac);
must(q.length === worlds.length, "one weight per case");
const lcm = q.reduce((l, [, d]) => {
  let [a, b] = [l, d];
  while (b) [a, b] = [b, a % b];
  return (l / a) * d;
}, 1n);
const share = q.map(([n, d]) => n * (lcm / d));
must(share.reduce((a, b) => a + b, 0n) === lcm, "world weights sum to one");
// Exhaustive branch and bound for a safe policy beating value against q.
let nodes = 0;
const table = {};
function beats() {
  nodes++;
  let bound = 0n;
  let next;
  for (let i = 0; i < worlds.length; i++) {
    const r = run(worlds[i], table);
    if (r.broken) return false; // fracture is permanent
    let best = r.points;
    if (r.need) {
      best += atlas.weights.slice(r.t).reduce((a, b) => a + b, 0);
      next ??= r.need;
    }
    bound += share[i] * BigInt(best);
  }
  if (bound * vd <= vn * lcm) return false; // cannot exceed the claim
  if (!next) return true;
  for (const bit of [0, 1]) {
    table[next] = bit;
    const found = beats();
    delete table[next];
    if (found) return true;
  }
  return false;
}
must(!beats(), "no safe policy exceeds the upper bound");
console.log(`ACCEPTED value=${cert.value} searchNodes=${nodes}`);
