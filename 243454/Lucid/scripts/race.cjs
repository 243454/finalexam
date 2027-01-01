// Live check against a running server: simultaneous seats, retries, guide leak.
const assert = require("node:assert/strict");
const { login } = require("./rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
async function call(token, path, body) {
  const r = await fetch(base + "/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}
(async () => {
  const [k, i, e] = await Promise.all(["keeper", "iris", "echo"].map(login));
  const path = "api/dive/race-" + Date.now();
  const world = (await call(k, "api/atlas")).body.worlds[0].id;
  await call(k, path, { key: "o", action: "open", version: 0, world });
  const before = (await call(e, path)).body;
  const cmd = { key: "i1", action: "choose", version: 1, seat: "iris", bit: 0 };
  const first = await call(i, path, cmd);
  assert.deepEqual((await call(e, path)).body, before);
  assert.equal((await call(i, path, { ...cmd, bit: 1 })).status, 409);
  const second = await call(e, path, { ...cmd, key: "e1", seat: "echo" });
  assert.equal(second.status, 201);
  const retry = await call(i, path, cmd);
  assert.deepEqual(retry.body, first.body);
  assert.equal((await call(i, path + "/events")).status, 403);
  console.log("PASS leak, conflicting key, shared beat ref, receipt replay");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
