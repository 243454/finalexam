// Keeper-only best intact score per world. Usage: node scripts/keeper.cjs <atlas>
process.env.ATLAS_FILE = process.argv[2] || "data/lantern.json";
const { atlas, score } = require("../dist/logic");
let paths = [[]];
for (let t = 0; t < atlas.weights.length; t++)
  paths = paths.flatMap((p) =>
    [0, 1, 2, 3].map((n) => [...p, { iris: n >> 1, echo: n & 1 }]),
  );
const rows = atlas.worlds.map((w) => {
  const ok = paths
    .map((trace) => ({ trace, ...score(w, trace) }))
    .filter((r) => !r.broken)
    .sort((a, b) => b.total - a.total);
  return {
    world: w.id,
    best: ok[0]?.total ?? "no intact path",
    plan: ok[0]?.trace.map((f) => "" + f.iris + f.echo).join(" "),
  };
});
const safe = rows.every((r) => typeof r.best === "number");
console.log(
  JSON.stringify(
    { rows, minimum: safe ? Math.min(...rows.map((r) => r.best)) : null },
    null,
    2,
  ),
);
