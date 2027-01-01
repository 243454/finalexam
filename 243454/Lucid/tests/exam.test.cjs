const test = require("node:test");
const assert = require("node:assert/strict");
const { atlas, cue, search, score, canonical } = require("../dist/logic");
const { opening, decide, project } = require("../dist/dive");
const { visible } = require("../dist/mail");
const { validateAtlas } = require("../dist/atlas");
const { generate } = require("../scripts/generate.cjs");
const { check } = require("../scripts/linear.cjs");
const { reinterpret } = require("../scripts/correct.cjs");
const open = (world, channel) =>
  decide(opening(), { action: "open", version: 0, world, channel }, "keeper");
const choose = (s, seat, bit, version = 1 + 2 * s.trace.length) =>
  decide(s, { action: "choose", version, seat, bit }, seat);

for (const [first, second] of [
  ["iris", "echo"],
  ["echo", "iris"],
])
  test(`both seats accept one beat reference, ${first} first`, () => {
    const s = choose(choose(open("A", "silent"), first, 0), second, 0);
    assert.equal(s.trace.length, 1);
    assert.equal(s.version, 3);
  });
for (const [seat, other] of [
  ["iris", "echo"],
  ["echo", "iris"],
])
  test(`${seat} view is unchanged by the sealed ${other} bit`, () => {
    const s = open("A", "silent");
    assert.deepEqual(project(choose(s, other, 1), seat), project(s, seat));
  });
test("second bit from one seat is refused", () =>
  assert.throws(() => choose(choose(open("A"), "iris", 0), "iris", 1)));
test("stale beat is refused", () => {
  const s = choose(choose(open("A"), "iris", 0), "echo", 0);
  assert.throws(() => choose(s, "iris", 0, 1));
});

// Paired observation: equal authorised histories must give equal views.
for (const channel of ["silent", "iris", "echo"])
  for (const seat of ["iris", "echo"])
    test(`paired views, ${seat}, channel ${channel}`, () => {
      let pairs = 0;
      for (const a of atlas.worlds)
        for (const b of atlas.worlds) {
          if (a.id >= b.id) continue;
          if (cue(a, seat, [], channel).key !== cue(b, seat, [], channel).key)
            continue;
          pairs++;
          assert.deepEqual(
            project(open(a.id, channel), seat),
            project(open(b.id, channel), seat),
          );
        }
      assert.ok(pairs > 0, "no eligible pair proves nothing");
    });

// Independent brute force over complete local tables.
function brute(a, channel) {
  const vectors = new Set();
  const table = {};
  (function go() {
    const pay = [];
    for (const w of a.worlds) {
      const did = { iris: "", echo: "" };
      let total = 0;
      let missed = false;
      for (let t = 0; t < a.weights.length; t++) {
        const now = {};
        for (const seat of ["iris", "echo"]) {
          const heard =
            channel !== "silent" && channel !== seat && t >= a.sendAfter
              ? w.link === "lost"
                ? "?"
                : did[channel][a.sendAfter - 1]
              : "_";
          const key = [seat, w[seat].slice(0, t + 1), did[seat], heard].join(
            "/",
          );
          if (!(key in table)) {
            for (const v of [0, 1]) {
              table[key] = v;
              go();
              delete table[key];
            }
            return;
          }
          now[seat] = table[key];
        }
        did.iris += now.iris;
        did.echo += now.echo;
        const tile = w.tiles[t][2 * now.iris + now.echo];
        if (tile === "X" || (tile === "-" && missed)) return;
        missed = tile === "-";
        if (tile === "+") total += a.weights[t];
      }
      pay.push(total);
    }
    vectors.add(pay.join());
  })();
  return [...vectors].sort();
}
for (const channel of ["silent", "iris", "echo"])
  test(`search equals brute force, ${channel}`, () => {
    const found = search(channel);
    assert.deepEqual(
      found.leaders.map((p) => p.pay.join()).sort(),
      brute(atlas, channel),
    );
  });
test("winner ordering is deterministic", () =>
  assert.equal(
    canonical(search("silent").leaders[0].policy),
    canonical(search("silent").leaders[0].policy),
  ));

for (let seed = 1; seed <= 12; seed++)
  test(`generated atlas seed ${seed} is valid and has a doomed world`, () => {
    const a = validateAtlas(generate(seed));
    assert.equal(brute(a, "iris").length, 0);
    assert.deepEqual(a, generate(seed));
  });
for (const [name, edit] of [
  ["unknown field", (a) => (a.extra = 1)],
  ["bad weight", (a) => (a.weights[0] = 10)],
  ["bad sendAfter", (a) => (a.sendAfter = 2)],
  ["duplicate id", (a) => (a.worlds[1].id = "A")],
  ["bad tile", (a) => (a.worlds[0].tiles[0] = "++")],
  ["bad signal", (a) => (a.worlds[0].iris = "2")],
])
  test(`atlas rejects ${name}`, () => {
    const a = generate(1);
    edit(a);
    assert.throws(() => validateAtlas(a));
  });

const add = { tag: "t1", version: 1, text: "bakery", op: "add", seen: [] };
const rm = {
  tag: "r1",
  version: 1,
  text: "bakery",
  op: "remove",
  seen: ["t1"],
};
test("removal may arrive before its addition", () =>
  assert.deepEqual(visible([rm, add]), []));
test("unobserved concurrent tag survives", () =>
  assert.equal(visible([add, { ...add, tag: "t2" }, rm])[0].tag, "t2"));
test("repeated operations are idempotent", () =>
  assert.deepEqual(visible([add, add, rm, rm]), []));

const op = (id, actor, start, end, args, response) => ({
  id,
  actor,
  key: id,
  start,
  end,
  args,
  response,
});
const opened = op(
  "o",
  "keeper",
  0,
  1,
  { action: "open", version: 0 },
  { status: 200, version: 1, phase: "Dreaming" },
);
const pick = (id, seat, start, status = 200, version = 1) =>
  op(
    id,
    seat,
    start,
    start + 5,
    { action: "choose", version: 1, seat, bit: 0 },
    status === 200 ? { status, version, phase: "Dreaming" } : { status },
  );
test("history: concurrent seats are linearizable", () =>
  assert.ok(
    check({
      beats: 2,
      ops: [opened, pick("a", "iris", 2, 200, 1), pick("b", "echo", 3, 200, 3)],
    }).linearizable,
  ));
test("history: two accepted bits for one seat are impossible", () =>
  assert.deepEqual(
    check({
      beats: 2,
      ops: [opened, pick("a", "iris", 2), pick("b", "iris", 3)],
    }).failingPrefix,
    ["o", "a", "b"],
  ));
test("history: lost reply may have taken effect", () =>
  assert.ok(
    check({
      beats: 2,
      ops: [
        opened,
        { ...pick("a", "iris", 2), end: null, response: null },
        pick("b", "echo", 10, 200, 3),
      ],
    }).linearizable,
  ));

const journal = [
  { iris: 0, echo: 0 },
  { iris: 1, echo: 0 },
  { iris: 0, echo: 1 },
];
const fixes = require("../evidence/corrections.json");
test("sequence zero equals the original scoring", () => {
  const w = atlas.worlds.find((x) => x.id === "D");
  assert.equal(
    reinterpret(atlas, "D", journal, fixes, 0).at(-1).total,
    score(w, journal).total,
  );
});
test("a later correction never changes an earlier sequence", () =>
  assert.deepEqual(
    reinterpret(atlas, "D", journal, fixes, 1),
    reinterpret(atlas, "D", journal, fixes.slice(0, 1), 1),
  ));
test("overlap uses the latest accepted sequence", () =>
  assert.equal(reinterpret(atlas, "D", journal, fixes, 2)[1].source, 2));
