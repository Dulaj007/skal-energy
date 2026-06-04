"use client";

import { useSyncExternalStore } from "react";
import { decodePack, encodePack, type Pack } from "./pack";

/**
 * The pack belongs to the whole page: the flavour chapters add to it, the builder shows
 * it. It lives in this browser, and a link with ?pack= replaces it.
 */
const KEY = "skal-pack";
const EMPTY: Pack = [];
const listeners = new Set<() => void>();
let current: Pack | null = null;

function read(): Pack {
  if (current) return current;
  const shared = new URLSearchParams(window.location.search).get("pack");
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(KEY);
  } catch {
    // Storage is switched off: the pack then lasts as long as the page is open.
  }
  return (current = decodePack(shared ?? stored));
}

export function setPack(next: Pack) {
  current = next;
  try {
    window.localStorage.setItem(KEY, encodePack(next));
  } catch {
    // See above.
  }
  listeners.forEach((listener) => listener());
}

export const getPack = () => read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const usePack = () => useSyncExternalStore(subscribe, read, () => EMPTY);
