import { BadRequestException } from "@nestjs/common";
function need(ok: unknown, why: string): asserts ok {
  if (!ok) throw new BadRequestException("Invalid atlas: " + why);
}
function fields(o: any, names: string[]) {
  need(o && typeof o === "object" && !Array.isArray(o), "object expected");
  need(
    Object.keys(o).sort().join() === [...names].sort().join(),
    "fields must be exactly " + names.join(", "),
  );
}
export function validateAtlas(a: any) {
  fields(a, ["title", "weights", "sendAfter", "worlds"]);
  need(typeof a.title === "string", "title");
  const H = a.weights?.length;
  need(Array.isArray(a.weights) && (H === 2 || H === 3), "H must be 2 or 3");
  need(
    a.weights.every((w: any) => Number.isInteger(w) && w >= 1 && w <= 9),
    "weights 1..9",
  );
  need(
    Number.isInteger(a.sendAfter) && a.sendAfter >= 1 && a.sendAfter < H,
    "sendAfter",
  );
  need(
    Array.isArray(a.worlds) && a.worlds.length >= 2 && a.worlds.length <= 8,
    "2..8 worlds",
  );
  const bits = new RegExp("^[01]{" + H + "}$");
  for (const w of a.worlds) {
    fields(w, ["id", "place", "iris", "echo", "link", "tiles"]);
    need(typeof w.id === "string" && /^[A-Z]$/.test(w.id), "world id");
    need(typeof w.place === "string" && w.place.trim(), "place");
    need(typeof w.iris === "string" && bits.test(w.iris), "iris");
    need(typeof w.echo === "string" && bits.test(w.echo), "echo");
    need(w.link === "clear" || w.link === "lost", "link");
    need(
      Array.isArray(w.tiles) &&
        w.tiles.length === H &&
        w.tiles.every(
          (t: any) => typeof t === "string" && /^[+\-X]{4}$/.test(t),
        ),
      "tiles",
    );
  }
  need(new Set(a.worlds.map((w: any) => w.id)).size === a.worlds.length, "ids");
  a.worlds.sort((x: any, y: any) => (x.id < y.id ? -1 : 1));
  return a;
}
