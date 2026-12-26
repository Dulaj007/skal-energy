"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { FLAVOUR_IDS, FLAVOURS } from "@/content";
import { sound } from "@/lib/sound";
import { type Frame, LOW, STACKED } from "@/stage/frame";
import type { Stage } from "@/stage/stage";
import { Logo } from "./Logo";
import { Pointer } from "./Pointer";
import { StageContext } from "./StageContext";

type State = "loading" | "on" | "off";

function canDraw() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

/**
 * Starts the 3D picture behind the page and keeps both in step. Without WebGL, or when a
 * file does not arrive, the page stays what the server sent: coloured chapters with all
 * the text and pictures of the cans.
 */
export function Experience({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [state, setState] = useState<State>("loading");
  const [loaded, setLoaded] = useState(0);
  const [chapter, setChapter] = useState(0);

  useEffect(() => {
    let alive = true;
    let made: Stage | null = null;
    let detach = () => {};
    const root = document.documentElement;

    const begin = async () => {
      if (!canDraw()) return setState("off");
      const { Stage } = await import("@/stage/stage");
      const { SHOTS, FIRST_FLAVOUR, INSIDE, PACK, OPEN } = await import("@/stage/shots");
      if (!alive || !canvas.current) return;
      const sections = [...document.querySelectorAll<HTMLElement>("[data-chapter]")];
      const shown = sections.map(() => -1);
      let opened = false;
      let end = Infinity;

      const stage = (made = new Stage({
        canvas: canvas.current,
        calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        onProgress: (done) => alive && setLoaded(done),
        onChapter: (index) => {
          if (!alive) return;
          setChapter(index);
          const { ink, wall } = SHOTS[index].world;
          root.style.setProperty("--ink", ink);
          root.style.setProperty("--wall-now", wall);
          document.querySelector('meta[name="theme-color"]')?.setAttribute("content", wall);
        },
        onFrame: ({ cursor, within }) => {
          sections.forEach((section, i) => {
            const seen = Math.max(0, Math.round((1 - Math.abs(cursor - i) * 1.9) * 100) / 100);
            if (seen === shown[i]) return;
            shown[i] = seen;
            section.style.setProperty("--seen", String(seen));
            section.toggleAttribute("data-away", seen < 0.05);
          });
          const last = sections[OPEN];
          last?.style.setProperty("--t", (within[OPEN] ?? 0).toFixed(3));
          const all = (cursor + (within[OPEN] ?? 0)) / (SHOTS.length - 0.2);
          root.style.setProperty("--ring", Math.min(1, all).toFixed(3));
          root.toggleAttribute("data-end", scrollY > end);
          const part = cursor % 1;
          sound.fizz(cursor > FIRST_FLAVOUR && cursor < INSIDE && part > 0.1 && part < 0.85 ? Math.sin(part * Math.PI) : 0);
          const open = cursor > OPEN - 0.4 && (within[OPEN] ?? 0) > 0.13;
          if (open && !opened) sound.crack();
          opened = open;
        },
      }));

      const element = canvas.current;
      const pins = sections.map((section) => section.querySelector<HTMLElement>(".pin")!);
      const header = document.querySelector<HTMLElement>(".header")!;
      const stacked = matchMedia(STACKED);
      const low = matchMedia(LOW);
      /**
       * The chapters are as high as the window with the address bar of a phone, the canvas is
       * as high as the window without it. Both stay the same when the bar comes and goes, so
       * the picture never jumps while somebody scrolls.
       */
      const frame = (): Frame => {
        const height = pins[0].offsetHeight;
        const size = { width: innerWidth, height, full: Math.max(height, element.clientHeight), low: low.matches && !stacked.matches };
        if (!stacked.matches) return { ...size, free: [], below: 0 };
        const free = pins.map((pin, i) => {
          const texts = [...pin.querySelectorAll<HTMLElement>(i === PACK ? ".tray" : ".panel")];
          const title = i === PACK ? pin.querySelector("h2") : null;
          const top = title ? title.offsetTop + title.offsetHeight + 8 : header.offsetHeight;
          const bottom = Math.min(...texts.map((text) => text.offsetTop)) - 12;
          sections[i].style.setProperty("--free-top", `${top}px`);
          sections[i].style.setProperty("--free-bottom", `${bottom}px`);
          return { top: top / height, bottom: bottom / height };
        });
        const place = pins[PACK].querySelector<HTMLElement>(".shelf-place")!;
        const stepper = place.querySelector<HTMLElement>(".stepper")!;
        return { ...size, free, below: stepper.offsetTop + stepper.offsetHeight - place.offsetHeight };
      };
      let known = "";
      const measure = () => {
        const now = frame();
        if (JSON.stringify(now) !== known) {
          known = JSON.stringify(now);
          stage.resize(now);
        }
        const spans = sections.map((section) => ({ top: section.getBoundingClientRect().top + scrollY, height: section.offsetHeight }));
        stage.measure(spans);
        end = spans[OPEN].top + spans[OPEN].height - header.offsetHeight / 2;
        placeShelf();
      };
      const placeShelf = () => {
        const places = stage.places();
        document.querySelectorAll<HTMLElement>(".shelf-place").forEach((element, i) => {
          element.style.setProperty("--x", `${places[i].x}px`);
          element.style.setProperty("--y", `${places[i].y}px`);
          element.style.setProperty("--w", `${places[i].width}px`);
          element.style.setProperty("--h", `${places[i].height}px`);
        });
      };
      const point = (event: PointerEvent) => event.pointerType === "mouse" && stage.point(event.clientX, event.clientY);
      /** Gives the page back its own colours and shows every text again. */
      const giveUp = () => {
        stage.dispose();
        for (const section of sections) {
          section.removeAttribute("data-away");
          for (const name of ["--seen", "--t", "--free-top", "--free-bottom"]) section.style.removeProperty(name);
        }
        root.removeAttribute("data-end");
        if (!alive) return;
        setStage(null);
        setState("off");
      };
      const lost = (event: Event) => {
        event.preventDefault();
        giveUp();
      };
      addEventListener("resize", measure);
      addEventListener("pointermove", point, { passive: true });
      element.addEventListener("webglcontextlost", lost);
      detach = () => {
        removeEventListener("resize", measure);
        removeEventListener("pointermove", point);
        element.removeEventListener("webglcontextlost", lost);
      };

      try {
        measure();
        await stage.start();
        if (!alive) return;
        measure();
        void document.fonts?.ready.then(() => alive && measure());
        setStage(stage);
        setState("on");
        if (process.env.NODE_ENV !== "production" || location.search.includes("film")) Object.assign(window, { stage, ready: true });
      } catch (error) {
        console.error("The 3D picture could not start:", error);
        giveUp();
      }
    };
    begin().catch((error) => {
      console.error("The 3D picture could not start:", error);
      if (alive) setState("off");
    });

    return () => {
      alive = false;
      detach();
      made?.dispose();
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.stage = state;
  }, [state]);

  const flavour = chapter - 2;
  const last = FLAVOUR_IDS.length - 1;
  return (
    <StageContext.Provider value={stage}>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      <div className="loader" aria-hidden={state !== "loading"} style={{ "--loaded": loaded } as CSSProperties}>
        <Logo />
        <span className="sr-only" role="status">
          {state === "loading" ? "Loading" : ""}
        </span>
      </div>
      {children}
      <nav className="dots" aria-label="Flavours" data-shown={flavour >= 0 && flavour < FLAVOUR_IDS.length}>
        {FLAVOUR_IDS.map((id, i) => (
          <a key={id} href={`#${id}`} data-fruit={id} aria-current={flavour === i || undefined} style={{ "--rind": FLAVOURS[id].rind } as CSSProperties}>
            <span>{FLAVOURS[id].english}</span>
          </a>
        ))}
      </nav>
      <Pointer fruit={FLAVOUR_IDS[flavour > last ? 0 : Math.max(0, flavour)]} />
    </StageContext.Provider>
  );
}
