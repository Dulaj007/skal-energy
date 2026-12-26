"use client";

import { useEffect, useRef } from "react";
import { FLAVOUR_IDS, FLAVOURS, type FlavourId } from "@/content";

const DROPS = 20;
/** Radius of the slice in pixels, also the radius it rolls on. */
const RADIUS = 22;
/** With frames longer than this the slice would trail behind the hand. */
const SLOW = 55;

interface Drop {
  element: HTMLElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** Seconds left, 0 when it is free. */
  life: number;
}

/**
 * Visitors with a mouse hold a slice of the fruit instead of the arrow. It rolls over the
 * page, becomes a ring around things that can be clicked, and gives juice when squeezed.
 * Touch screens, high contrast and slow computers keep what they have.
 */
export function Pointer({ fruit }: { fruit: FlavourId }) {
  const holder = useRef<HTMLDivElement>(null);
  const now = useRef(fruit);
  const change = useRef<() => void>(null);

  useEffect(() => {
    now.current = fruit;
    change.current?.();
  }, [fruit]);

  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(forced-colors: active)").matches) return;
    const root = document.documentElement;
    const box = holder.current!;
    const hand = box.querySelector<HTMLElement>(".pointer-hand")!;
    const slice = box.querySelector<HTMLElement>(".pointer-slice")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const drops: Drop[] = [...box.querySelectorAll<HTMLElement>("i")].map((element) => ({ element, x: 0, y: 0, vx: 0, vy: 0, size: 0, life: 0 }));
    let x = 0;
    let y = 0;
    let turn = 0;
    let travelled = 0;
    let frame = 0;
    let last = 0;
    let slow = 0;
    let worn: FlavourId | undefined;

    /** The fruit of the chapter, or the one of the can under the pointer. */
    const dress = (under: Element | null) => {
      const id = (under?.closest<HTMLElement>("[data-fruit]")?.dataset.fruit as FlavourId | undefined) ?? now.current;
      if (id === worn) return;
      worn = id;
      box.style.setProperty("--fruit", String(FLAVOUR_IDS.indexOf(id)));
      box.style.setProperty("--rind", FLAVOURS[id].rind);
      box.style.setProperty("--juice", FLAVOURS[id].world.glow);
    };
    change.current = () => dress(document.elementFromPoint(x, y));

    const fly = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
      last = time;
      let busy = false;
      for (const drop of drops) {
        if (!drop.life) continue;
        drop.life = Math.max(0, drop.life - dt);
        drop.vy += 1500 * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        const speed = Math.hypot(drop.vx, drop.vy);
        const long = 1 + Math.min(0.9, speed / 900);
        const size = drop.size * Math.min(1, drop.life * 5);
        drop.element.style.transform = `translate(${drop.x}px, ${drop.y}px) rotate(${Math.atan2(drop.vy, drop.vx)}rad) scale(${size * long}, ${size / long})`;
        busy ||= drop.life > 0;
      }
      frame = busy ? requestAnimationFrame(fly) : 0;
    };
    const juice = (count: number, power: number, vx = 0, vy = 0) => {
      if (calm.matches) return;
      for (const drop of drops) {
        if (drop.life || !count) continue;
        count--;
        const angle = Math.random() * Math.PI * 2;
        const force = power * (0.45 + Math.random() * 0.75);
        Object.assign(drop, { x, y, vx: vx + Math.cos(angle) * force, vy: vy + Math.sin(angle) * force - power * 0.45, size: 0.45 + Math.random() * 0.75, life: 0.45 + Math.random() * 0.4 });
      }
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(fly);
      }
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return leave();
      // The browser moves its arrow itself. Ours has to wait for the page.
      slow += (Math.min(400, performance.now() - event.timeStamp) - slow) * 0.06;
      if (slow > SLOW) return stop();
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      const under = event.target instanceof Element ? event.target : null;
      x = event.clientX;
      y = event.clientY;
      hand.style.transform = `translate(${x}px, ${y}px)`;
      const over = under?.closest("a, button, summary, label");
      box.toggleAttribute("data-over", Boolean(over && !over.matches(":disabled")));
      dress(under);
      if (!root.hasAttribute("data-pointer")) return root.setAttribute("data-pointer", "");
      if (calm.matches) return;
      turn += (dx + dy * 0.35) / RADIUS;
      slice.style.rotate = `${turn}rad`;
      travelled += Math.hypot(dx, dy);
      // A quick hand spills a little.
      if (Math.hypot(dx, dy) > 42 && travelled > 260) {
        travelled = 0;
        juice(1, 60, dx * 4, dy * 4);
      }
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !root.hasAttribute("data-pointer")) return;
      box.setAttribute("data-down", "");
      juice(10, 330);
    };
    const up = () => box.removeAttribute("data-down");
    const leave = () => root.removeAttribute("data-pointer");
    const out = (event: PointerEvent) => !event.relatedTarget && leave();

    const all = new AbortController();
    const options = { passive: true, signal: all.signal };
    const stop = () => {
      all.abort();
      cancelAnimationFrame(frame);
      change.current = null;
      leave();
    };
    addEventListener("pointermove", move, options);
    addEventListener("pointerdown", down, options);
    addEventListener("pointerup", up, options);
    addEventListener("pointercancel", up, options);
    addEventListener("pointerout", out, options);
    addEventListener("blur", up, options);
    return stop;
  }, []);

  return (
    <div className="pointer" ref={holder} aria-hidden="true">
      {Array.from({ length: DROPS }, (_, i) => (
        <i key={i} />
      ))}
      <span className="pointer-hand">
        <span className="pointer-ring" />
        <span className="pointer-slice" />
      </span>
    </div>
  );
}
