// Bitemporal reinterpretation of a recorded performance (offline tool).
// Usage: node scripts/correct.cjs <atlas> <journal.json> <corrections.json> <sequence>
// A correction: {sequence, world, from, to, tiles[], author, reason}; [from,to).
function effective(original, corrections, world, beat, sequence) {
  const hit = corrections
    .filter(
      (c) =>
        c.world === world &&
        c.sequence <= sequence &&
        beat >= c.from &&
        beat < c.to,
    )
    .sort((a, b) => b.sequence - a.sequence)[0];
  return hit
    ? { tile: hit.tiles[beat - hit.from], source: hit.sequence }
    : { tile: original, source: 0 };
}
function reinterpret(atlas, id, trace, corrections, sequence) {
  const world = atlas.worlds.find((w) => w.id === id);
  let total = 0;
  let missed = false;
  let broken = false;
  return trace.map((f, i) => {
    const e = effective(world.tiles[i], corrections, id, i + 1, sequence);
    const result = e.tile[2 * f.iris + f.echo];
    broken ||= result === "X" || (result === "-" && missed);
    missed = result === "-";
    if (result === "+") total += atlas.weights[i];
    return { beat: i + 1, pair: f, ...e, result, total, broken };
  });
}
module.exports = { reinterpret };
if (require.main === module) {
  const fs = require("node:fs");
  const [a, j, c, n] = process.argv.slice(2);
  const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
  const last = read(j).at(-1).snapshot;
  console.log(
    JSON.stringify(
      reinterpret(read(a), last.world, last.trace, read(c), Number(n)),
      null,
      2,
    ),
  );
}
