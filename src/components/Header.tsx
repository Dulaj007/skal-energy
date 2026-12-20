"use client";

import { useState } from "react";
import { usePack } from "@/lib/pack-store";
import { PACK_SIZE } from "@/lib/pack";
import { sound } from "@/lib/sound";
import { Logo } from "./Logo";
import { Menu } from "./Menu";

export function Header() {
  const pack = usePack();
  const [loud, setLoud] = useState(false);
  const toggle = () => {
    setLoud(!loud);
    void sound.toggle(!loud);
  };
  return (
    <header className="header">
      <a href="#top" className="header-logo" aria-label="Skal, back to the top">
        <Logo />
      </a>
      <nav aria-label="Main">
        <a href="#flavours">Flavours</a>
        <a href="#inside">Inside</a>
        <a href="#pack">
          Six-pack <span className="count">{pack.length}/{PACK_SIZE}</span>
        </a>
      </nav>
      <button type="button" className="sound" aria-pressed={loud} onClick={toggle}>
        <span className="bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="sr-only">Sound</span>
      </button>
      <Menu loud={loud} onSound={toggle} />
    </header>
  );
}
