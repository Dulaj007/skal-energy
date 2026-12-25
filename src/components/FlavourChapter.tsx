import type { Flavour } from "@/content";
import { sideOf } from "@/stage/sides";
import { AddCan } from "./AddCan";

export function FlavourChapter({ flavour, index }: { flavour: Flavour; index: number }) {
  const { id, swedish, english, line, note, tastes } = flavour;
  return (
    <section id={id} data-chapter={id} className={`chapter flavour ${sideOf(index) > 0 ? "text-left" : "text-right"}`} aria-labelledby={`${id}-name`}>
      <div className="pin">
        <div className="panel">
          <h2 id={`${id}-name`}>{english}</h2>
          <p className="line">{line}</p>
          <p>{note}</p>
          <ul className="tastes" aria-label="Tastes of">
            {tastes.map((taste) => (
              <li key={taste}>{taste}</li>
            ))}
          </ul>
          <AddCan id={id} english={english} />
          <span className="sr-only">Its Swedish name on the can is {swedish}.</span>
        </div>
      </div>
    </section>
  );
}
