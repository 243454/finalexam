// Linearizability checker with its own sequential model (no production imports).
// Usage: node scripts/linear.cjs history.json
// history: {beats, ops:[{id,actor,key,start,end,args,response}]}
// end/response null = unacknowledged: it may or may not have taken effect.
// response: {status:200|403|409, version, phase}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function step(s, op, beats) {
  const c = op.args;
  const done = s.receipts[op.key];
  if (done)
    return done.actor === op.actor && same(done.args, c)
      ? [s, done.response]
      : [s, { status: 409 }];
  if (op.actor !== (c.action === "choose" ? c.seat : "keeper"))
    return [s, { status: 403 }];
  const ref = s.phase === "Asleep" ? 0 : 1 + 2 * s.beat;
  if (c.version !== (c.action === "choose" ? ref : s.version))
    return [s, { status: 409 }];
  const n = structuredClone(s);
  if (c.action === "open" && n.phase === "Asleep") n.phase = "Dreaming";
  else if (c.action === "choose" && n.phase === "Dreaming") {
    if (n.pending[c.seat] !== undefined) return [s, { status: 409 }];
    n.pending[c.seat] = c.bit;
    if (Object.keys(n.pending).length === 2) {
      n.pending = {};
      if (++n.beat === beats) n.phase = "Awake";
    }
  } else if (c.action === "publish" && n.phase === "Awake")
    n.phase = "Published";
  else return [s, { status: 409 }];
  n.version++;
  const guide = c.action === "choose";
  const response = {
    status: 200,
    version: guide ? 1 + 2 * n.beat : n.version,
    phase: n.phase,
  };
  n.receipts[op.key] = { actor: op.actor, args: c, response };
  return [n, response];
}
function explain(ops, beats) {
  const start = {
    phase: "Asleep",
    version: 0,
    beat: 0,
    pending: {},
    receipts: {},
  };
  function go(state, left, order) {
    if (left.every((o) => !o.response)) return { order, state };
    for (const op of left) {
      // Real time: nothing still waiting may have finished before op began.
      if (left.some((o) => o !== op && o.end !== null && o.end < op.start))
        continue;
      const [next, got] = step(state, op, beats);
      if (op.response && !same(got, op.response)) continue;
      const found = go(
        next,
        left.filter((o) => o !== op),
        [...order, op.id],
      );
      if (found) return found;
    }
    return null;
  }
  return go(start, ops, []);
}
function check({ beats, ops }) {
  if (ops.length > 8) throw Error("At most eight operations");
  const sorted = [...ops].sort(
    (a, b) => a.start - b.start || (a.key < b.key ? -1 : 1),
  );
  const all = explain(sorted, beats);
  if (all) return { linearizable: true, order: all.order };
  for (let n = 1; n <= sorted.length; n++)
    if (!explain(sorted.slice(0, n), beats))
      return {
        linearizable: false,
        failingPrefix: sorted.slice(0, n).map((o) => o.id),
      };
}
module.exports = { check };
if (require.main === module) {
  const fs = require("node:fs");
  const input = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  console.log(JSON.stringify(check(input), null, 2));
}
