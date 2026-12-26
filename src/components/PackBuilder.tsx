"use client";

import { type CSSProperties, useRef, useState } from "react";
import { FLAVOURS, flavours, type FlavourId } from "@/content";
import { addCan, countOf, describePack, encodePack, PACK_SIZE, removeCan, surprise } from "@/lib/pack";
import { setPack, usePack } from "@/lib/pack-store";
import { sound } from "@/lib/sound";
import { useStage } from "./StageContext";

const nameOf = (id: FlavourId) => FLAVOURS[id].english;

/** Six cans to choose from in the picture, six places to fill below them. */
export function PackBuilder() {
  const pack = usePack();
  const stage = useStage();
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const free = PACK_SIZE - pack.length;

  const say = (text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 4000);
  };

  const add = (id: FlavourId) => {
    if (!free) return say("Six is six. Take one out first.");
    setPack(addCan(pack, id));
    sound.pop();
  };

  const share = async () => {
    const link = new URL(window.location.pathname, window.location.origin);
    link.searchParams.set("pack", encodePack(pack));
    link.hash = "pack";
    const data = { title: "My Skal six-pack", text: describePack(pack, nameOf), url: link.href };
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(link.href);
        say("Link copied. Send it to somebody thirsty.");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") window.prompt("Copy this link:", link.href);
    }
  };

  const picture = async () => {
    const file = await stage?.photo(pack);
    if (!file) return say("The picture did not work out. Try again.");
    const url = URL.createObjectURL(file);
    const link = Object.assign(document.createElement("a"), { href: url, download: "my-skal-six-pack.png" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say("Saved as my-skal-six-pack.png");
  };

  return (
    <div className="builder">
      <ul className="shelf">
        {flavours.map(({ id, english, rind, onRind }, i) => {
          const count = countOf(pack, id);
          return (
            <li key={id} className="shelf-place" data-fruit={id} style={{ "--rind": rind, "--on-rind": onRind } as CSSProperties} onPointerEnter={() => stage?.highlight(i)} onPointerLeave={() => stage?.highlight(-1)}>
              <button type="button" className="shelf-can" onClick={() => add(id)} onFocus={(event) => event.currentTarget.matches(":focus-visible") && stage?.highlight(i)} onBlur={() => stage?.highlight(-1)} aria-label={`Add ${english}`} />
              <span className="shelf-name">{english}</span>
              <span className="stepper">
                <button type="button" disabled={!count} onClick={() => setPack(removeCan(pack, id))} aria-label={`Take out one ${english}`}>
                  &minus;
                </button>
                <output aria-label={`${english} in the pack`}>{count}</output>
                <button type="button" disabled={!free} onClick={() => add(id)} aria-label={`Add one ${english}`}>
                  +
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="tray">
        <ol className="slots" aria-label="Your six-pack">
          {Array.from({ length: PACK_SIZE }, (_, i) => {
            const id = pack[i];
            return (
              <li key={i} className={id ? "slot taken" : "slot"} data-fruit={id} style={id && ({ "--rind": FLAVOURS[id].rind } as CSSProperties)}>
                <span className="sr-only">{id ? nameOf(id) : "empty"}</span>
              </li>
            );
          })}
        </ol>
        <p className="state" role="status">
          {message || (free ? (pack.length ? `${free} to go` : "Tap a can to put it in") : "That is a good six.")}
        </p>
        <div className="actions">
          {free > 0 ? (
            <button type="button" className="button" onClick={() => setPack(surprise(pack))}>
              Surprise me
            </button>
          ) : (
            <>
              <button type="button" className="button" onClick={() => void share()}>
                Share my pack
              </button>
              {stage && (
                <button type="button" className="button quiet" onClick={() => void picture()}>
                  Save a picture
                </button>
              )}
            </>
          )}
          {pack.length > 0 && (
            <button type="button" className="button bare" onClick={() => setPack([])}>
              Start again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
