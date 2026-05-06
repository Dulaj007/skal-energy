import { Logo } from "@/components/Logo";
import { flavours } from "@/content";

/** Names, colours and words of the range. The cans follow. */
export default function Page() {
  return (
    <main>
      <h1>
        <Logo />
      </h1>
      {flavours.map(({ id, english, line, note, world }) => (
        <section key={id} style={{ background: world.wall, color: world.ink, padding: 32 }}>
          <h2>{english}</h2>
          <p>{line}</p>
          <p>{note}</p>
        </section>
      ))}
    </main>
  );
}
