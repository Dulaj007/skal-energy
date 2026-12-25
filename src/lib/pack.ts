import { FLAVOUR_IDS, type FlavourId } from "@/content";

/** A six-pack is a list of up to six flavours, in the order they were added. */
export type Pack = readonly FlavourId[];
export const PACK_SIZE = 6;

/** One letter per flavour keeps the link short: ?pack=oollbd */
const LETTERS: Record<FlavourId, string> = { "blood-orange": "o", pineapple: "a", lime: "l", blueberry: "b", "passion-fruit": "p", "dragon-fruit": "d" };

export const encodePack = (pack: Pack) => pack.map((id) => LETTERS[id]).join("");

/** Reads a pack from a link. Unknown letters are skipped, everything after six is cut. */
export function decodePack(text: string | null | undefined): Pack {
  return [...(text ?? "").toLowerCase()].flatMap((letter) => FLAVOUR_IDS.filter((id) => LETTERS[id] === letter)).slice(0, PACK_SIZE);
}

export const addCan = (pack: Pack, id: FlavourId): Pack => (pack.length < PACK_SIZE ? [...pack, id] : pack);

/** Takes out the last can of a flavour. */
export function removeCan(pack: Pack, id: FlavourId): Pack {
  const at = pack.lastIndexOf(id);
  return at < 0 ? pack : pack.filter((_, i) => i !== at);
}

export const countOf = (pack: Pack, id: FlavourId) => pack.filter((other) => other === id).length;

/** Fills the free places at random. An already full pack is replaced. */
export function surprise(pack: Pack, random: () => number = Math.random): Pack {
  const next = pack.length >= PACK_SIZE ? [] : [...pack];
  while (next.length < PACK_SIZE) next.push(FLAVOUR_IDS[Math.floor(random() * FLAVOUR_IDS.length) % FLAVOUR_IDS.length]);
  return next;
}

/** "2 Blood orange, 1 Lime" */
export function describePack(pack: Pack, name: (id: FlavourId) => string) {
  return FLAVOUR_IDS.filter((id) => pack.includes(id))
    .map((id) => `${countOf(pack, id)} ${name(id)}`)
    .join(", ");
}
