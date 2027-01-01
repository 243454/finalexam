// Seeded atlas generator. Usage: node scripts/generate.cjs <seed>
// Always includes: repeated prefixes, equal signals under different names,
// a lost line and one world (Z) that cannot be preserved.
function generate(seed) {
  let x = seed >>> 0 || 1;
  const rand = (n) => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x % n;
  };
  const bits = () => "" + rand(2) + rand(2);
  const tile = () => [0, 1, 2, 3].map(() => "++-X"[rand(4)]).join("");
  const world = (id, iris, echo, link, tiles) => ({
    id,
    place: "Room " + id + " seed " + seed,
    iris,
    echo,
    link,
    tiles,
  });
  const a = bits();
  const b = bits();
  return {
    title: "Generated " + seed,
    weights: [1 + rand(9), 1 + rand(9)],
    sendAfter: 1,
    worlds: [
      world("A", a, b, "clear", [tile(), tile()]),
      world("B", a, b, "lost", [tile(), tile()]),
      world("Z", bits(), bits(), "clear", ["XXXX", tile()]),
    ],
  };
}
module.exports = { generate };
if (require.main === module)
  console.log(JSON.stringify(generate(Number(process.argv[2] || 1)), null, 2));
