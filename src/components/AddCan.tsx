"use client";

import type { FlavourId } from "@/content";
import { addCan, countOf, PACK_SIZE } from "@/lib/pack";
import { setPack, usePack } from "@/lib/pack-store";
import { sound } from "@/lib/sound";

/** Puts one can of a flavour into the six-pack. */
export function AddCan({ id, english }: { id: FlavourId; english: string }) {
  const pack = usePack();
  const count = countOf(pack, id);
  const full = pack.length >= PACK_SIZE;
  if (full)
    return (
      <a className="button" href="#pack">
        Your pack is full, have a look
      </a>
    );
  return (
    <button
      type="button"
      className="button"
      onClick={() => {
        setPack(addCan(pack, id));
        sound.pop();
      }}
    >
      Add to my six-pack
      <span className="sr-only">: {english}</span>
      {count > 0 && (
        <span className="tally" key={count}>
          {count}
          <span className="sr-only"> in the pack</span>
        </span>
      )}
    </button>
  );
}
