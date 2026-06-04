import { describe, expect, it } from "vitest";
import { FLAVOUR_IDS, FLAVOURS } from "@/content";
import { addCan, countOf, decodePack, describePack, encodePack, type Pack, PACK_SIZE, removeCan, surprise } from "@/lib/pack";

const mixed: Pack = ["blood-orange", "lime", "blood-orange", "dragon-fruit"];

describe("a six-pack", () => {
  it("survives the way through a link", () => {
    expect(encodePack(mixed)).toBe("olod");
    expect(decodePack("olod")).toEqual(mixed);
    expect(decodePack(encodePack(FLAVOUR_IDS))).toEqual(FLAVOUR_IDS);
  });

  it("ignores what is wrong in a link", () => {
    expect(decodePack(null)).toEqual([]);
    expect(decodePack("")).toEqual([]);
    expect(decodePack("O?x-<L>")).toEqual(["blood-orange", "lime"]);
    expect(decodePack("oooooooooo")).toHaveLength(PACK_SIZE);
  });

  it("never holds more than six cans", () => {
    let pack: Pack = [];
    for (let i = 0; i < 9; i++) pack = addCan(pack, "lime");
    expect(pack).toHaveLength(PACK_SIZE);
  });

  it("gives back the last can of a flavour and leaves the others in order", () => {
    expect(removeCan(mixed, "blood-orange")).toEqual(["blood-orange", "lime", "dragon-fruit"]);
    expect(removeCan(mixed, "pineapple")).toBe(mixed);
  });

  it("fills the free places and keeps what was chosen", () => {
    const next = surprise(mixed, () => 0.999);
    expect(next.slice(0, 4)).toEqual(mixed);
    expect(next.slice(4)).toEqual(["dragon-fruit", "dragon-fruit"]);
  });

  it("starts a new surprise when it is already full", () => {
    const full = surprise([], () => 0);
    expect(full).toEqual(Array(PACK_SIZE).fill("blood-orange"));
    expect(surprise(full, () => 0.2)).toEqual(Array(PACK_SIZE).fill("pineapple"));
  });

  it("can be read out", () => {
    expect(countOf(mixed, "blood-orange")).toBe(2);
    expect(describePack(mixed, (id) => FLAVOURS[id].english)).toBe("2 Blood orange, 1 Lime, 1 Dragon fruit");
  });
});
