"use client";

import { type CSSProperties, useRef } from "react";
import { flavours } from "@/content";

/** All places of the page, for windows in which the header has no room for them. */
export function Menu({ loud, onSound }: { loud: boolean; onSound: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" className="menu-button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span aria-hidden="true" />
        <span className="sr-only">Menu</span>
      </button>
      <dialog ref={dialog} className="menu" aria-label="Menu" onClick={(event) => (event.target as Element).closest("a") && close()}>
        <button type="button" className="menu-button open" onClick={close}>
          <span aria-hidden="true" />
          <span className="sr-only">Close the menu</span>
        </button>
        <ul className="menu-flavours">
          {flavours.map(({ id, english, rind, world }) => (
            <li key={id}>
              <a href={`#${id}`} style={{ "--rind": rind, "--flesh": world.wall } as CSSProperties}>
                {english}
              </a>
            </li>
          ))}
        </ul>
        <ul className="menu-more">
          <li>
            <a href="#inside">What is inside</a>
          </li>
          <li>
            <a href="#pack">Build a six-pack</a>
          </li>
          <li>
            <a href="#questions">Good questions</a>
          </li>
        </ul>
        <button type="button" className="button quiet menu-sound" aria-pressed={loud} onClick={onSound}>
          <span className="bars" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            Sound <span aria-hidden="true">{loud ? "on" : "off"}</span>
          </span>
        </button>
      </dialog>
    </>
  );
}
