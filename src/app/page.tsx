import type { CSSProperties } from "react";
import { Experience } from "@/components/Experience";
import { FlavourChapter } from "@/components/FlavourChapter";
import { Header } from "@/components/Header";
import { Logo } from "@/components/Logo";
import { PackBuilder } from "@/components/PackBuilder";
import { CHEERS, flavours, NIGHT, PITH, type World } from "@/content";

const colours = (world: World, rind: string, onRind: string) => ({ "--wall": world.wall, "--ink": world.ink, "--rind": rind, "--on-rind": onRind }) as CSSProperties;

const [orange] = flavours;

const FACTS = [
  ["80 mg", "caffeine, about one espresso"],
  ["11 g", "cane sugar, in the whole can"],
  ["48", "kilocalories"],
  ["5", "ingredients, all of them readable"],
];

const QUESTIONS = [
  ["Can I buy it?", "No. Skal is a concept brand and this website is a design study. No drink is for sale, and nothing you do here places an order."],
  ["Is there really peel in it?", "That is the idea of the recipe: most of the aroma of a citrus fruit sits in its skin, so the whole fruit goes into the press. The recipe exists on paper only."],
  ["How much caffeine is that?", "80 mg in 250 ml, which is 32 mg per 100 ml. A 60 ml espresso has about the same. Drinks like this are not recommended for children or for pregnant or breast-feeding women."],
  ["How do you say it?", "Skal like “skahl”, with a long a. Skål sounds like “skohl”. Raise a can while you say it and nobody will mind the accent."],
];

export default function Page() {
  return (
    <Experience>
      <Header />
      <main id="top">
        <section data-chapter="hero" className="chapter hero" style={colours(orange.world, orange.rind, orange.onRind)}>
          <div className="pin">
            <div className="panel">
              <h1>Energy with the peel on</h1>
              <p>Six fruits, pressed whole, in a can that wears their skin.</p>
              <a className="button" href="#flavours">
                Start peeling
              </a>
            </div>
          </div>
        </section>

        <section id="skin" data-chapter="skin" className="chapter skin text-left" style={colours(orange.world, orange.rind, orange.onRind)}>
          <div className="pin">
            <div className="panel">
              <h2>
                Skal <span className="said">[skɑːl]</span>
              </h2>
              <p className="line">Swedish for peel, rind, skin.</p>
              <p>
                So that is what the can is made to feel like. Every flavour has the skin of its fruit pressed into the metal. You could tell all six apart in the dark.
              </p>
            </div>
          </div>
        </section>

        <div id="flavours">
          {flavours.map((flavour, i) => (
            <div key={flavour.id} style={colours(flavour.world, flavour.rind, flavour.onRind)}>
              <FlavourChapter flavour={flavour} index={i} />
            </div>
          ))}
        </div>

        <section id="inside" data-chapter="inside" className="chapter inside" style={colours(NIGHT, "#ffb36b", "#1d0c1c")}>
          <div className="pin">
            <div className="panel">
              <h2>Under the last peel there is only fruit</h2>
              <p>Sparkling water, juice and peel of the whole fruit, cane sugar, citric acid, natural caffeine. That is the full list.</p>
            </div>
            <dl className="facts">
              {FACTS.map(([value, label]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pack" data-chapter="pack" className="chapter pack" style={colours(PITH, "#c62d10", "#fff3e4")}>
          <div className="pin">
            <h2>Six places, six flavours, your maths</h2>
            <PackBuilder />
          </div>
        </section>

        <section id="open" data-chapter="open" className="chapter open" style={colours(CHEERS, "#2b0409", "#ffe6cf")}>
          <div className="pin">
            <div className="panel first">
              <h2>Now open it</h2>
              <p>The ring has been waiting for this.</p>
            </div>
            <div className="panel last">
              <p className="line">Skål! Swedish for cheers.</p>
              <a className="button" href="#pack">
                Build a six-pack
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div id="questions" className="questions">
          <h2>Good questions</h2>
          <div>
            {QUESTIONS.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
        <div className="small">
          <Logo />
          <p>
            A concept brand by <a href="https://github.com/Dulaj007">Dulaj</a>. The cans, fruits and sounds are made with code:{" "}
            <a href="https://github.com/Dulaj007/skal-energy">see how on GitHub</a>.
          </p>
          <p>High caffeine content (32 mg/100 ml). Not recommended for children or pregnant or breast-feeding women.</p>
        </div>
      </footer>
    </Experience>
  );
}
